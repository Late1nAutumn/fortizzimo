using System.Text.Json;

namespace FortizzimoHelper;

internal sealed record VolumeInfo(string Root, string? Serial, string Label, string Fs, ulong Capacity);

internal static class VolumeService
{
    private const int NameBuf = 261;
    private const uint DRIVE_REMOVABLE = 2;
    private const uint DRIVE_FIXED = 3;
    private const uint SEM_FAILCRITICALERRORS = 1;

    static VolumeService()
    {
        // Avoid "insert disk" dialogs for empty card readers.
        Native.SetErrorMode(SEM_FAILCRITICALERRORS);
    }

    public static string VolumeRootOf(string path)
    {
        var buf = new char[NameBuf];
        if (!Native.GetVolumePathName(path, buf, buf.Length))
            return Path.GetPathRoot(path) ?? path;
        return new string(buf).TrimEnd('\0');
    }

    public static VolumeInfo? Get(string path)
    {
        var root = VolumeRootOf(path);
        if (!root.EndsWith('\\')) root += "\\";
        var name = new char[NameBuf];
        var fs = new char[NameBuf];
        if (!Native.GetVolumeInformation(root, name, name.Length, out var serial, out _, out _, fs, fs.Length))
            return null;
        Native.GetDiskFreeSpaceEx(root, out _, out var total, out _);
        return new VolumeInfo(root, serial.ToString("X8"), new string(name).TrimEnd('\0'), new string(fs).TrimEnd('\0'), total);
    }

    public static List<VolumeInfo> List()
    {
        var list = new List<VolumeInfo>();
        var mask = Native.GetLogicalDrives();
        for (var i = 0; i < 26; i++)
        {
            if ((mask & (1u << i)) == 0) continue;
            var root = $"{(char)('A' + i)}:\\";
            var type = Native.GetDriveType(root);
            if (type != DRIVE_REMOVABLE && type != DRIVE_FIXED) continue;
            var v = Get(root);
            if (v != null) list.Add(v);
        }
        return list;
    }

    public static void WriteJson(Utf8JsonWriter w, VolumeInfo v)
    {
        w.WriteStartObject();
        w.WriteString("root", v.Root);
        w.WriteString("serial", v.Serial);
        w.WriteString("label", v.Label);
        w.WriteString("fs", v.Fs);
        w.WriteNumber("capacity", v.Capacity);
        w.WriteEndObject();
    }
}
