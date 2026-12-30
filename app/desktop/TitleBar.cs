using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace AecToolbar.Desktop;

/// <summary>Makes the Windows title bar match the app. The colours are --bar and the text colour in app/ui/src/index.css.</summary>
internal static class TitleBar
{
    private const int DarkMode = 20, CaptionColour = 35, TextColour = 36;
    private const int WindowsChooses = -1;

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(nint window, int attribute, ref int value, int size);

    /// <param name="theme">system, light or dark.</param>
    public static void Colour(Form window, string theme)
    {
        var dark = theme == "dark" || (theme != "light" && WindowsIsDark());
        // People who use a contrast theme have chosen every colour, so leave theirs alone.
        var plain = SystemInformation.HighContrast;
        Set(window, DarkMode, dark && !plain ? 1 : 0);
        // Windows 10 can't set exact colours and ignores these two. It still goes dark.
        Set(window, CaptionColour, plain ? WindowsChooses : ColorTranslator.ToWin32(ColorTranslator.FromHtml(dark ? "#0f1011" : "#e4e2da")));
        Set(window, TextColour, plain ? WindowsChooses : ColorTranslator.ToWin32(ColorTranslator.FromHtml(dark ? "#e9e9e6" : "#1c1c1a")));
    }

    private static void Set(Form window, int attribute, int value) => _ = DwmSetWindowAttribute(window.Handle, attribute, ref value, sizeof(int));

    private static bool WindowsIsDark() => Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1) is 0;
}
