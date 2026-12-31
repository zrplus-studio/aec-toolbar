using System.Diagnostics;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AecToolbar.Core;

namespace AecToolbar.Desktop;

public sealed record PyRevitCopy(string Name, string Path, string Version, bool Used, bool CanRemove);
public sealed record PyRevitExtension(string Name, bool On);
public sealed record PyRevitUse(string Year, string Version, string Path);
public sealed record PyRevitStatus(string Installed, List<PyRevitUse> Revit, string Updates, bool RevitOpen, List<PyRevitCopy> Copies, List<PyRevitExtension> Extensions, bool CanUpdate, bool CanExtend, bool CanConfigure, bool HasTool);
public sealed record Newest(string Version, string AdminUrl, string AdminSha256, string UserUrl, string UserSha256, DateTime Checked);

/// <summary>A front for pyRevit's own command-line tool and its official downloads.</summary>
public static class PyRevit
{
    private static readonly HttpClient web = NewWeb();
    private static HttpClient NewWeb()
    {
        var c = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("AEC-Toolbar");
        return c;
    }

    public static bool RevitOpen() => Process.GetProcessesByName("Revit").Length > 0;
    public static void NeedRevitClosed()
    {
        if (RevitOpen()) throw new RefusedException("Revit is open. Save your work and close it, then try again. This app never closes Revit for you.");
    }

    private static string Data(Environment.SpecialFolder f, string path) => Path.Combine(Environment.GetFolderPath(f), path);
    private static string ConfigFile => Data(Environment.SpecialFolder.ApplicationData, @"pyRevit\pyRevit_config.ini");

    private static Dictionary<string, Dictionary<string, string>> Config()
    {
        Dictionary<string, Dictionary<string, string>> all = new(StringComparer.OrdinalIgnoreCase);
        var section = all[""] = [];
        foreach (var l in File.Exists(ConfigFile) ? File.ReadAllLines(ConfigFile) : [])
            if (Regex.Match(l, @"^\s*\[(.+)\]\s*$") is { Success: true } s) section = all[s.Groups[1].Value] = new(StringComparer.OrdinalIgnoreCase);
            else if (l.Split('=', 2) is [var k, var v]) section[k.Trim()] = v.Trim();
        return all;
    }

    /// <summary>The language pyRevit shows, so the editor shows the same names.</summary>
    public static string Locale() => Config().GetValueOrDefault("core")?.GetValueOrDefault("user_locale")?.Trim('"') is { Length: > 0 } l ? l : Rules.Current.DefaultLocale;

    /// <summary>pyRevit folders that Revit loads, from Revit's own add-in files.</summary>
    private static List<(string Year, string Folder)> Attached()
    {
        List<(string, string)> all = [];
        foreach (var root in new[] { Environment.SpecialFolder.CommonApplicationData, Environment.SpecialFolder.ApplicationData })
        {
            var addins = Data(root, @"Autodesk\Revit\Addins");
            if (!Directory.Exists(addins)) continue;
            foreach (var d in Directory.GetDirectories(addins))
            {
                var f = Path.Combine(d, "pyRevit.addin");
                if (!File.Exists(f)) continue;
                for (var at = Path.GetDirectoryName(Regex.Match(File.ReadAllText(f), "<Assembly>(.*?)</Assembly>").Groups[1].Value); !string.IsNullOrEmpty(at); at = Path.GetDirectoryName(at))
                    if (File.Exists(VersionFile(at))) { all.Add((Path.GetFileName(d), at)); break; }
            }
        }
        return all;
    }
    private static bool UpdatesMine() => Attached().Any(a => a.Folder.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), StringComparison.OrdinalIgnoreCase));

    /// <summary>Revit versions in the usual place, so one without pyRevit is listed too.</summary>
    private static List<string> RevitYears() => [.. RevitFolders().Select(r => r.Year)];
    public static List<(string Year, string Folder)> RevitFolders()
    {
        var at = Data(Environment.SpecialFolder.ProgramFiles, "Autodesk");
        return Directory.Exists(at) ? [.. Directory.GetDirectories(at, "Revit 20*").Where(d => File.Exists(Path.Combine(d, "Revit.exe"))).Select(d => (Path.GetFileName(d)["Revit ".Length..], d))] : [];
    }
    private static string VersionFile(string folder) => Path.Combine(folder, @"pyrevitlib\pyrevit\version");
    private static string VersionOf(string folder) => File.Exists(VersionFile(folder)) ? File.ReadAllText(VersionFile(folder)).Trim() : "";

    private static string? Tool()
    {
        var folders = Attached().Select(a => a.Folder).Append(Data(Environment.SpecialFolder.ProgramFiles, "pyRevit-Master")).Append(Data(Environment.SpecialFolder.ApplicationData, "pyRevit-Master"));
        return folders.Select(f => Path.Combine(f, @"bin\pyrevit.exe")).FirstOrDefault(File.Exists);
    }

    public static async Task<string> Run(params string[] arguments)
    {
        var (code, output, errors) = await Ask(TimeSpan.FromSeconds(90), arguments);
        return code == 0 ? output : throw new RefusedException($"pyRevit's tool reported a problem. {errors.Trim()} {output.Trim()}".Trim());
    }

    private static async Task<(int Code, string Output, string Errors)> Ask(TimeSpan longest, params string[] arguments)
    {
        var tool = Tool() ?? throw new RefusedException("pyRevit's own command-line tool was not found. Install pyRevit first.");
        var start = new ProcessStartInfo(tool, arguments) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
        using var p = Process.Start(start)!;
        var (output, errors) = (p.StandardOutput.ReadToEndAsync(), p.StandardError.ReadToEndAsync());
        using var limit = new CancellationTokenSource(longest);
        try { await p.WaitForExitAsync(limit.Token); }
        catch (OperationCanceledException) { p.Kill(true); throw new RefusedException("pyRevit's tool did not answer."); }
        return (p.ExitCode, await output, await errors);
    }

    // Testing a script. pyRevit runs it in the open model, then undoes the changes. Only a click in Revit can let it start.

    /// <summary>off, closed (no Revit that can test) or ready.</summary>
    public static async Task<string> CanTest()
    {
        if (Config().GetValueOrDefault("agent")?.GetValueOrDefault("enabled")?.ToLowerInvariant() != "true") return "off";
        using var found = JsonDocument.Parse(await Run("agent", "status", "--json"));
        return found.RootElement.GetArrayLength() > 0 ? "ready" : "closed";
    }
    public static Task AllowTests(bool on) => Run("configs", "agent", on ? "enable" : "disable");

    public static async Task<TestResult> Test(string script, string toolbar, string name)
    {
        const int seconds = 120;
        List<string> arguments = ["agent", "run", script, "--mode=dry_run", $"--engine={(Review.UsesCPython(script) ? "cpython" : "ironpython")}", $"--title=Test {name}", $"--timeout={seconds}"];
        var shared = Path.Combine(toolbar, Rules.Current.SharedCode);
        // pyRevit only accepts a folder on this PC here.
        if (Directory.Exists(shared) && !shared.StartsWith(@"\\")) arguments.Add($"--workspace={shared}");
        var (_, output, errors) = await Ask(TimeSpan.FromSeconds(seconds + 60), [.. arguments]);
        var result = TestResult.Read(output, errors);
        if (result.State == "session") await Ask(TimeSpan.FromSeconds(20), "agent", "session", "request", $"--reason=AEC Toolbar would like to test {name}. Changes are undone.");
        return result;
    }

    /// <summary>The Python library of the pyRevit on this PC, which also has its guides to writing scripts.</summary>
    public static string? Library() => Tool() is { } tool && Path.Combine(Path.GetDirectoryName(Path.GetDirectoryName(tool))!, Rules.Current.Guides.Root) is var l && Directory.Exists(l) ? l : null;

    public static async Task<PyRevitStatus> Status()
    {
        var used = Attached();
        var versions = used.Select(u => VersionOf(u.Folder)).Where(v => v != "").OrderByDescending(Order).ToList();
        var config = Config();
        bool Can(string key) => config.GetValueOrDefault("core")?.GetValueOrDefault(key) != "false";
        List<PyRevitCopy> copies = [];
        if (Tool() is not null)
            try
            {
                using var env = JsonDocument.Parse(await Run("env", "--json"));
                foreach (var c in env.RootElement.GetProperty("clones").EnumerateArray())
                {
                    var path = c.GetProperty("clonePath").GetString()!;
                    var inUse = used.Any(u => u.Folder.Equals(path, StringComparison.OrdinalIgnoreCase));
                    var mine = path.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), StringComparison.OrdinalIgnoreCase);
                    copies.Add(new(c.GetProperty("name").GetString()!, path, VersionOf(path), inUse, !inUse && mine && Directory.Exists(path)));
                }
            }
            catch (Exception e) when (e is JsonException or KeyNotFoundException or RefusedException) { Settings.Note($"Could not list pyRevit copies. {e.Message}", true); }
        var folders = used.Select(u => Path.Combine(u.Folder, "extensions")).Append(Data(Environment.SpecialFolder.ApplicationData, @"pyRevit\Extensions")).Distinct(StringComparer.OrdinalIgnoreCase).Where(Directory.Exists);
        var extensions = folders.SelectMany(f => Directory.GetDirectories(f, "*.extension")).Select(d => Path.GetFileName(d)!).Where(n => !n.StartsWith("pyRevitCore", StringComparison.OrdinalIgnoreCase)).Distinct().Order()
            .Select(n => new PyRevitExtension(Path.GetFileNameWithoutExtension(n), config.GetValueOrDefault(n)?.GetValueOrDefault("disabled") != "true")).ToList();
        return new(versions.FirstOrDefault() ?? "", [.. used.Select(u => new PyRevitUse(u.Year, VersionOf(u.Folder), u.Folder)).Concat(RevitYears().Except(used.Select(u => u.Year)).Select(y => new PyRevitUse(y, "", ""))).OrderBy(u => u.Year)], UpdatesMine() ? "mine" : "everyone", RevitOpen(), copies, extensions, Can("usercanupdate"), Can("usercanextend"), Can("usercanconfig"), Tool() is not null);
    }

    public static long Order(string version) => Regex.Matches(version + ".0.0", @"\d+").Take(3).Aggregate(0L, (n, m) => n * 10_000 + long.Parse(m.Value));

    private static string NewestFile => Path.Combine(Settings.Home, "pyrevit-newest.json");

    /// <summary>Asks GitHub at most once a day unless told to look again, because offices share one internet address and GitHub limits each.</summary>
    public static async Task<Newest> LookForNewest(bool again)
    {
        var last = File.Exists(NewestFile) ? JsonSerializer.Deserialize<Newest>(File.ReadAllText(NewestFile), Office.Json) : null;
        if (last is not null && DateTime.UtcNow - last.Checked < (again ? TimeSpan.FromMinutes(5) : TimeSpan.FromDays(1))) return last;
        try
        {
            using var r = JsonDocument.Parse(await web.GetStringAsync("https://api.github.com/repos/pyrevitlabs/pyRevit/releases/latest"));
            string adminUrl = "", adminSha = "", userUrl = "", userSha = "";
            foreach (var a in r.RootElement.GetProperty("assets").EnumerateArray())
            {
                var name = a.GetProperty("name").GetString()!;
                var url = a.GetProperty("browser_download_url").GetString()!;
                var sha = (a.TryGetProperty("digest", out var d) ? d.GetString() ?? "" : "").Replace("sha256:", "");
                if (Regex.IsMatch(name, @"^pyRevit_[\d.]+_admin_signed\.exe$")) (adminUrl, adminSha) = (url, sha);
                else if (Regex.IsMatch(name, @"^pyRevit_[\d.]+_signed\.exe$")) (userUrl, userSha) = (url, sha);
            }
            var newest = new Newest(r.RootElement.GetProperty("tag_name").GetString()!.TrimStart('v'), adminUrl, adminSha, userUrl, userSha, DateTime.UtcNow);
            if (adminSha == "" || userSha == "") throw new RefusedException("pyRevit's latest release does not have the files this app expects.");
            Directory.CreateDirectory(Settings.Home);
            File.WriteAllText(NewestFile, JsonSerializer.Serialize(newest, Office.Json));
            return newest;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or KeyNotFoundException)
        {
            return last ?? throw new RefusedException("Could not check for a newer pyRevit. You may be offline, or your office may have used up GitHub's hourly limit. Try again later.");
        }
    }

    /// <summary>Downloads an official installer and checks it is complete and genuinely signed.</summary>
    public static async Task<(string File, string Signer)> Download(string url, string sha256, string folder)
    {
        if (!url.StartsWith("https://github.com/pyrevitlabs/pyRevit/releases/download/", StringComparison.Ordinal)) throw new RefusedException("That is not pyRevit's official download.");
        Directory.CreateDirectory(folder);
        var file = Path.Combine(folder, Path.GetFileName(new Uri(url).LocalPath));
        if (!File.Exists(file) || Folders.Hash(file) != sha256)
        {
            try
            {
                await using var from = await web.GetStreamAsync(url);
                await using var to = File.Create(file);
                await from.CopyToAsync(to);
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { throw new RefusedException("The download did not finish. Check your internet connection and try again."); }
            if (Folders.Hash(file) != sha256) { File.Delete(file); throw new RefusedException("The download is not the file pyRevit published, so it was deleted."); }
        }
        if (Signature.Of(file) is not { } signer) throw new RefusedException("The installer's signature is not valid, so it was not used.");
        return (file, signer);
    }

    /// <summary>Runs the installer. Windows asks for approval itself.</summary>
    public static async Task Install()
    {
        NeedRevitClosed();
        var newest = await LookForNewest(false);
        // Keep the kind of install the PC already has, so there is never one of each.
        var mine = UpdatesMine();
        var (file, _) = mine ? await Download(newest.UserUrl, newest.UserSha256, Path.Combine(Settings.Home, "downloads")) : await Download(newest.AdminUrl, newest.AdminSha256, Path.Combine(Settings.Home, "downloads"));
        try
        {
            using var p = Process.Start(new ProcessStartInfo(file, "/SILENT /NORESTART") { UseShellExecute = true })!;
            await p.WaitForExitAsync();
            if (p.ExitCode != 0) throw new RefusedException("pyRevit's installer stopped before it finished.");
        }
        catch (System.ComponentModel.Win32Exception) { throw new RefusedException("The installer did not start. Windows needs your approval to install pyRevit."); }
        File.Delete(file);
    }

    public static async Task RemoveCopy(string name)
    {
        NeedRevitClosed();
        var copy = (await Status()).Copies.Find(c => c.Name == name && c.CanRemove) ?? throw new RefusedException("That copy is in use or can't be removed from here.");
        await Run("clones", "forget", name);
        Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(copy.Path, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
    }
}

public static class Signature
{
    /// <summary>Who signed a file, or null when Windows does not trust the signature.</summary>
    public static string? Of(string file)
    {
        var start = new ProcessStartInfo("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "if ((Get-AuthenticodeSignature -LiteralPath $env:AEC_FILE).Status -eq 'Valid') { 'ok' }"]) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true };
        start.Environment["AEC_FILE"] = file;
        // Without this, PowerShell 7's module folder can stop Windows PowerShell finding the command.
        start.Environment.Remove("PSModulePath");
        using var p = Process.Start(start)!;
        if (p.StandardOutput.ReadToEnd().Trim() != "ok") return null;
#pragma warning disable SYSLIB0057 // The replacement can't read the certificate inside a signed program.
        using var c = new X509Certificate2(X509Certificate.CreateFromSignedFile(file));
#pragma warning restore SYSLIB0057
        return c.GetNameInfo(X509NameType.SimpleName, false);
    }
}
