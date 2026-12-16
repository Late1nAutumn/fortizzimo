using System.Runtime.InteropServices;

namespace FortizzimoHelper;

// Registered window messages for the Electron main window's taskbar thumbnail toolbar.
// Electron re-adds its thumbar buttons only on "TaskbarCreated" (Explorer restart); posting
// that message after each "TaskbarButtonCreated" (window shown again) restores them.
internal static class WindowMessages
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern uint RegisterWindowMessageW(string name);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool PostMessageW(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    public static uint Register(string name) => RegisterWindowMessageW(name);

    public static bool Post(long hwnd, uint msg) => PostMessageW(new IntPtr(hwnd), msg, IntPtr.Zero, IntPtr.Zero);
}
