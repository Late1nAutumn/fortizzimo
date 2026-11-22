using System.Runtime.InteropServices;
using System.Runtime.InteropServices.Marshalling;
using System.Text.Json;

namespace FortizzimoHelper;

internal sealed record AudioDevice(string Id, string Name, bool IsDefault);

[GeneratedComClass]
internal sealed partial class NotificationClient : IMMNotificationClient
{
    private readonly AudioService _svc;
    public NotificationClient(AudioService svc) => _svc = svc;

    public int OnDeviceStateChanged(IntPtr deviceId, uint newState) { _svc.OnDevicesChanged(); return 0; }
    public int OnDeviceAdded(IntPtr deviceId) { _svc.OnDevicesChanged(); return 0; }
    public int OnDeviceRemoved(IntPtr deviceId) { _svc.OnDevicesChanged(); return 0; }
    public int OnPropertyValueChanged(IntPtr deviceId, PropertyKey key) => 0;

    public int OnDefaultDeviceChanged(EDataFlow flow, ERole role, IntPtr defaultDeviceId)
    {
        if (flow == EDataFlow.eRender && role == ERole.eConsole)
            _svc.OnDefaultChanged(defaultDeviceId == IntPtr.Zero ? null : Marshal.PtrToStringUni(defaultDeviceId));
        return 0;
    }
}

[GeneratedComClass]
internal sealed partial class VolumeCallback : IAudioEndpointVolumeCallback
{
    private readonly AudioService _svc;
    private readonly string _deviceId;
    public VolumeCallback(AudioService svc, string deviceId) { _svc = svc; _deviceId = deviceId; }

    public int OnNotify(IntPtr data)
    {
        // AUDIO_VOLUME_NOTIFICATION_DATA: Guid(16) bMuted(4) fMasterVolume(4) ...
        var muted = Marshal.ReadInt32(data, 16) != 0;
        var level = BitConverter.Int32BitsToSingle(Marshal.ReadInt32(data, 20));
        _svc.OnVolume(_deviceId, level, muted);
        return 0;
    }
}

internal sealed class AudioService
{
    private readonly JsonLineChannel _ch;
    private readonly StrategyBasedComWrappers _cw = new();
    private IMMDeviceEnumerator? _enum;
    private NotificationClient? _notify;
    private readonly object _lock = new();
    private readonly Dictionary<string, (IAudioEndpointVolume vol, VolumeCallback cb)> _subs = new();
    private Timer? _resubTimer;

    public AudioService(JsonLineChannel ch) => _ch = ch;

    public void Start()
    {
        Native.CoInitializeEx(IntPtr.Zero, Native.COINIT_MULTITHREADED);
        var hr = Native.CoCreateInstance(Native.CLSID_MMDeviceEnumerator, IntPtr.Zero, Native.CLSCTX_ALL,
            Native.IID_IMMDeviceEnumerator, out var ptr);
        Marshal.ThrowExceptionForHR(hr);
        _enum = (IMMDeviceEnumerator)_cw.GetOrCreateObjectForComInstance(ptr, CreateObjectFlags.None);
        Marshal.Release(ptr);
        _notify = new NotificationClient(this);
        _enum.RegisterEndpointNotificationCallback(_notify);
        Resubscribe();
    }

    private static string? DeviceId(IMMDevice d)
    {
        if (d.GetId(out var p) != 0 || p == IntPtr.Zero) return null;
        var s = Marshal.PtrToStringUni(p);
        Native.CoTaskMemFree(p);
        return s;
    }

    private static string FriendlyName(IMMDevice d)
    {
        if (d.OpenPropertyStore(Native.STGM_READ, out var store) != 0) return "";
        var key = Native.PKEY_Device_FriendlyName;
        if (store.GetValue(ref key, out var pv) != 0) return "";
        var name = pv.vt == Native.VT_LPWSTR ? Marshal.PtrToStringUni(pv.p) ?? "" : "";
        Native.PropVariantClear(ref pv);
        return name;
    }

    public string? DefaultId()
    {
        if (_enum!.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eConsole, out var d) != 0) return null;
        return DeviceId(d);
    }

    public List<AudioDevice> List()
    {
        var res = new List<AudioDevice>();
        var def = DefaultId();
        if (_enum!.EnumAudioEndpoints(EDataFlow.eRender, Native.DEVICE_STATE_ACTIVE, out var coll) != 0) return res;
        coll.GetCount(out var n);
        for (uint i = 0; i < n; i++)
        {
            if (coll.Item(i, out var d) != 0) continue;
            var id = DeviceId(d);
            if (id == null) continue;
            res.Add(new AudioDevice(id, FriendlyName(d), id == def));
        }
        return res;
    }

    private IAudioEndpointVolume? Activate(IMMDevice d)
    {
        var iid = Native.IID_IAudioEndpointVolume;
        if (d.Activate(ref iid, Native.CLSCTX_ALL, IntPtr.Zero, out var p) != 0 || p == IntPtr.Zero) return null;
        var vol = (IAudioEndpointVolume)_cw.GetOrCreateObjectForComInstance(p, CreateObjectFlags.None);
        Marshal.Release(p);
        return vol;
    }

    public (float scalar, bool muted)? GetVolume(string id)
    {
        if (_enum!.GetDevice(id, out var d) != 0) return null;
        var v = Activate(d);
        if (v == null) return null;
        v.GetMasterVolumeLevelScalar(out var level);
        v.GetMute(out var m);
        return (level, m != 0);
    }

    // Register volume callbacks on all active render devices.
    private void Resubscribe()
    {
        lock (_lock)
        {
            foreach (var (_, s) in _subs) s.vol.UnregisterControlChangeNotify(s.cb);
            _subs.Clear();
            if (_enum!.EnumAudioEndpoints(EDataFlow.eRender, Native.DEVICE_STATE_ACTIVE, out var coll) != 0) return;
            coll.GetCount(out var n);
            for (uint i = 0; i < n; i++)
            {
                if (coll.Item(i, out var d) != 0) continue;
                var id = DeviceId(d);
                if (id == null) continue;
                var vol = Activate(d);
                if (vol == null) continue;
                var cb = new VolumeCallback(this, id);
                if (vol.RegisterControlChangeNotify(cb) == 0) _subs[id] = (vol, cb);
            }
        }
    }

    public void OnDevicesChanged()
    {
        // Debounce: device notifications arrive in bursts; resubscribe off the callback thread.
        lock (_lock)
        {
            _resubTimer?.Dispose();
            _resubTimer = new Timer(_ =>
            {
                Resubscribe();
                _ch.Event("devicesChanged", _ => { });
            }, null, 300, Timeout.Infinite);
        }
    }

    public void OnDefaultChanged(string? id) => _ch.Event("defaultDeviceChanged", w => w.WriteString("id", id));

    public void OnVolume(string id, float level, bool muted) => _ch.Event("deviceVolumeChanged", w =>
    {
        w.WriteString("id", id);
        w.WriteNumber("percent", (int)MathF.Round(level * 100));
        w.WriteBoolean("muted", muted);
    });

    public static void WriteDevice(Utf8JsonWriter w, AudioDevice d)
    {
        w.WriteStartObject();
        w.WriteString("id", d.Id);
        w.WriteString("name", d.Name);
        w.WriteBoolean("isDefault", d.IsDefault);
        w.WriteEndObject();
    }
}
