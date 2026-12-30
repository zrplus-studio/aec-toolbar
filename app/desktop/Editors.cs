using System.Diagnostics;
using AecToolbar.Core;
using Microsoft.Win32;

namespace AecToolbar.Desktop;

/// <summary>The program that opens scripts. Notepad unless the person chose another.</summary>
internal static class Editors
{
    public sealed record Editor(string Name, string Path);
    private static readonly Editor notepad = new("Notepad", "");

    /// <summary>Editors people often have. Each is looked for where Windows lists programs, then in its usual folders.</summary>
    private static readonly (string Name, string File, string[] Places)[] known =
    [
        ("VS Code", "Code.exe", [@"%LOCALAPPDATA%\Programs\Microsoft VS Code", @"%ProgramFiles%\Microsoft VS Code"]),
        ("Notepad++", "notepad++.exe", [@"%ProgramFiles%\Notepad++", @"%ProgramFiles(x86)%\Notepad++"]),
        ("Sublime Text", "sublime_text.exe", [@"%ProgramFiles%\Sublime Text", @"%ProgramFiles%\Sublime Text 3"]),
        ("Cursor", "Cursor.exe", [@"%LOCALAPPDATA%\Programs\cursor"]),
        ("VSCodium", "VSCodium.exe", [@"%LOCALAPPDATA%\Programs\VSCodium", @"%ProgramFiles%\VSCodium"]),
    ];
    /// <summary>These would run the script instead of showing it.</summary>
    private static readonly string[] runners = ["python", "pythonw", "py", "pyw", "ipy", "ipyw", "ipy32", "ipy64", "cmd", "powershell", "pwsh", "wscript", "cscript", "mshta", "rundll32", "explorer", "pyrevit", "revit"];

    public static object View()
    {
        var chosen = Chosen();
        List<Editor> all = [notepad, .. known.Select(k => Find(k.File, k.Places) is { } at ? new Editor(k.Name, at) : null).OfType<Editor>()];
        if (!all.Contains(chosen)) all.Add(chosen);
        return new { chosen, all };
    }

    private static Editor Chosen()
    {
        var path = Settings.Load().Editor;
        if (path == "") return notepad;
        var k = known.FirstOrDefault(k => k.File.Equals(Path.GetFileName(path), StringComparison.OrdinalIgnoreCase));
        if (k.Name is not null) return new(k.Name, path);
        var said = File.Exists(path) ? FileVersionInfo.GetVersionInfo(path).FileDescription?.Trim() : null;
        return new(said is { Length: > 0 and < 40 } ? said : Path.GetFileNameWithoutExtension(path), path);
    }

    private static string? Find(string file, string[] places)
    {
        foreach (var root in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using var key = root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths\" + file);
            if ((key?.GetValue(null) as string)?.Trim('"') is { Length: > 0 } at && File.Exists(at)) return at;
        }
        return places.Select(p => Path.Combine(Environment.ExpandEnvironmentVariables(p), file)).FirstOrDefault(File.Exists);
    }

    public static void Choose(string path)
    {
        if (path != "")
        {
            if (!Path.IsPathFullyQualified(path) || !path.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || !File.Exists(path)) throw new RefusedException("Choose a program. Its name ends in .exe.");
            var name = Path.GetFileNameWithoutExtension(path).ToLowerInvariant();
            if (runners.Contains(name) || name.StartsWith("python3")) throw new RefusedException("That program would run the script instead of opening it. Choose a text or code editor.");
        }
        Settings.Change(p => p with { Editor = path });
    }

    public static void Open(string script)
    {
        var e = Chosen();
        if (e.Path != "" && !File.Exists(e.Path)) throw new RefusedException($"{e.Name} is no longer on this PC. Choose another editor in Settings.");
        Process.Start(new ProcessStartInfo(e.Path == "" ? "notepad.exe" : e.Path, [script]) { UseShellExecute = false })?.Dispose();
    }
}
