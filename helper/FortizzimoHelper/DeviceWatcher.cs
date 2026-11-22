namespace FortizzimoHelper;

// Detects drive arrival/removal by polling the logical drive mask.
internal sealed class DeviceWatcher
{
    private const int PollMs = 2000;
    private readonly JsonLineChannel _ch;
    private uint _mask;

    public DeviceWatcher(JsonLineChannel ch)
    {
        _ch = ch;
        _mask = Native.GetLogicalDrives();
    }

    public void Start()
    {
        var t = new Thread(Loop) { IsBackground = true, Name = "drive-watch" };
        t.Start();
    }

    private void Loop()
    {
        while (true)
        {
            Thread.Sleep(PollMs);
            var m = Native.GetLogicalDrives();
            if (m == _mask) continue;
            var added = m & ~_mask;
            var removed = _mask & ~m;
            _mask = m;
            var kind = added != 0 ? "arrival" : "removal";
            var roots = new List<string>();
            for (var i = 0; i < 26; i++)
                if (((added | removed) & (1u << i)) != 0) roots.Add($"{(char)('A' + i)}:\\");
            _ch.Event("volumesChanged", w =>
            {
                w.WriteString("kind", kind);
                w.WriteStartArray("roots");
                foreach (var r in roots) w.WriteStringValue(r);
                w.WriteEndArray();
            });
        }
    }
}
