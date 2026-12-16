using System.Text;
using System.Text.Json;
using FortizzimoHelper;

const string Version = "0.1.0";

var ch = new JsonLineChannel();
var audio = new AudioService(ch);
string? audioError = null;
try
{
    audio.Start();
}
catch (Exception e)
{
    audioError = e.Message;
}
new DeviceWatcher(ch).Start();

using var stdin = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
string? line;
while ((line = stdin.ReadLine()) != null)
{
    if (string.IsNullOrWhiteSpace(line)) continue;
    long id = 0;
    try
    {
        using var doc = JsonDocument.Parse(line);
        var root = doc.RootElement;
        id = root.GetProperty("id").GetInt64();
        var method = root.GetProperty("method").GetString();
        root.TryGetProperty("params", out var p);
        switch (method)
        {
            case "ping":
                ch.Result(id, w =>
                {
                    w.WriteStartObject();
                    w.WriteString("version", Version);
                    w.WriteString("audioError", audioError);
                    w.WriteEndObject();
                });
                break;
            case "getVolumeInfo":
            {
                var v = VolumeService.Get(p.GetProperty("path").GetString()!);
                if (v == null) ch.Error(id, "Volume information unavailable");
                else ch.Result(id, w => VolumeService.WriteJson(w, v));
                break;
            }
            case "listVolumes":
            {
                var list = VolumeService.List();
                ch.Result(id, w =>
                {
                    w.WriteStartArray();
                    foreach (var v in list) VolumeService.WriteJson(w, v);
                    w.WriteEndArray();
                });
                break;
            }
            case "listAudioDevices":
            {
                if (audioError != null) { ch.Error(id, audioError); break; }
                var list = audio.List();
                ch.Result(id, w =>
                {
                    w.WriteStartArray();
                    foreach (var d in list) AudioService.WriteDevice(w, d);
                    w.WriteEndArray();
                });
                break;
            }
            case "getDefaultDevice":
            {
                if (audioError != null) { ch.Error(id, audioError); break; }
                var def = audio.DefaultId();
                ch.Result(id, w => { w.WriteStartObject(); w.WriteString("id", def); w.WriteEndObject(); });
                break;
            }
            case "getDeviceVolume":
            {
                if (audioError != null) { ch.Error(id, audioError); break; }
                var r = audio.GetVolume(p.GetProperty("id").GetString()!);
                if (r == null) { ch.Error(id, "Device not found"); break; }
                ch.Result(id, w =>
                {
                    w.WriteStartObject();
                    w.WriteNumber("scalar", r.Value.scalar);
                    w.WriteNumber("percent", (int)MathF.Round(r.Value.scalar * 100));
                    w.WriteBoolean("muted", r.Value.muted);
                    w.WriteEndObject();
                });
                break;
            }
            case "registerWindowMessage":
            {
                var msg = WindowMessages.Register(p.GetProperty("name").GetString()!);
                if (msg == 0) { ch.Error(id, "RegisterWindowMessage failed"); break; }
                ch.Result(id, w => { w.WriteStartObject(); w.WriteNumber("msg", msg); w.WriteEndObject(); });
                break;
            }
            case "postWindowMessage":
            {
                var ok = WindowMessages.Post(long.Parse(p.GetProperty("hwnd").GetString()!), p.GetProperty("msg").GetUInt32());
                if (!ok) { ch.Error(id, "PostMessage failed"); break; }
                ch.Result(id, w => { w.WriteStartObject(); w.WriteEndObject(); });
                break;
            }
            default:
                ch.Error(id, "Unknown method: " + method);
                break;
        }
    }
    catch (Exception e)
    {
        ch.Error(id, e.Message);
    }
}
