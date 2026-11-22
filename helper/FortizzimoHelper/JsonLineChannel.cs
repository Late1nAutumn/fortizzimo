using System.Text;
using System.Text.Json;

namespace FortizzimoHelper;

// Serialized writer of JSON Lines to stdout. Safe to call from any thread.
internal sealed class JsonLineChannel
{
    private readonly Stream _out = Console.OpenStandardOutput();
    private readonly object _lock = new();

    public void Write(Action<Utf8JsonWriter> build)
    {
        using var ms = new MemoryStream();
        using (var w = new Utf8JsonWriter(ms))
        {
            build(w);
        }
        ms.WriteByte((byte)'\n');
        lock (_lock)
        {
            ms.Position = 0;
            ms.CopyTo(_out);
            _out.Flush();
        }
    }

    public void Event(string name, Action<Utf8JsonWriter> data)
    {
        Write(w =>
        {
            w.WriteStartObject();
            w.WriteString("event", name);
            w.WritePropertyName("data");
            w.WriteStartObject();
            data(w);
            w.WriteEndObject();
            w.WriteEndObject();
        });
    }

    public void Result(long id, Action<Utf8JsonWriter> writeValue)
    {
        Write(w =>
        {
            w.WriteStartObject();
            w.WriteNumber("id", id);
            w.WritePropertyName("result");
            writeValue(w);
            w.WriteEndObject();
        });
    }

    public void Error(long id, string message)
    {
        Write(w =>
        {
            w.WriteStartObject();
            w.WriteNumber("id", id);
            w.WriteString("error", message);
            w.WriteEndObject();
        });
    }

    public static readonly Encoding Utf8NoBom = new UTF8Encoding(false);
}
