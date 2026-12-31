using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using AecToolbar.Core;

namespace AecToolbar.Desktop;

/// <summary>Everything the page can ask for. Anything not listed in <see cref="Call"/> is refused.</summary>
internal sealed class Api(Form window)
{
    private static readonly string version = typeof(Api).Assembly.GetName().Version!.ToString(3);
    private static readonly HttpClient web = new() { Timeout = TimeSpan.FromSeconds(15) };
    private readonly SemaphoreSlim turn = new(1);
    private Opened? open;
    private Office? office;

    private sealed record Session(string Path, ToolbarModel Toolbar, List<Problem> Problems, List<BackupInfo> Backups, string? Interrupted, string Office, bool InRevit, Dictionary<string, string>? Ids = null);
    private sealed record Checked(ChangedFile File, bool Seen, TestResult? Test)
    {
        public string Path => File.Path;
    }
    private sealed record OfficeView(string Folder, List<Release> Releases, ToolbarModel? Latest, OfficeState State, List<PcStatus> Pcs, string ThisPc, ErrorReport Errors, List<ModelHistory> Models, List<int> WithoutFiles);

    private readonly string thisApp = Editing.App(Environment.UserName, Environment.MachineName, Settings.Home);
    /// <summary>The office folder that holds this app's note.</summary>
    private string? noted;

    private Task<List<Colleague>> ImHere(bool unsaved)
    {
        var (at, toolbar, before) = (open is null ? null : office?.Folder, open?.Folder, noted);
        noted = at;
        return Task.Run(() =>
        {
            if (before is not null && before != at) Editing.Leave(before, thisApp);
            return at is null ? [] : Editing.Here(at, thisApp, Path.GetFileName(toolbar)!, Environment.UserName, Environment.MachineName, unsaved);
        });
    }
    /// <summary>Tells colleagues this app has closed. A slow network must not keep the window open.</summary>
    public void Leave() { if (noted is { } at) Task.Run(() => Editing.Leave(at, thisApp)).Wait(2000); }

    public async Task<object?> Call(string method, JsonElement a)
    {
        string S(string name) => a.GetProperty(name).GetString() ?? "";
        bool B(string name) => a.GetProperty(name).GetBoolean();
        int N(string name) => a.GetProperty(name).GetInt32();
        T J<T>(string name) => a.GetProperty(name).Deserialize<T>(Office.Json)!;
        // Slow jobs that don't touch the open toolbar must not hold up saving it.
        var alone = !(method.StartsWith("pyrevit") || method is "update" or "products" or "log" or "web" or "aiDraft" or "aiAsk" or "aiReferences" or "aiReference" or "aiAddLink" or "aiRemoveLink" or "aiStop" or "aiModels" or "revitCommands" or "canTest" or "allowTests" or "test" or "stored" or "editing");
        if (alone) await turn.WaitAsync();
        try
        {
            switch (method)
            {
                case "start":
                    Reader.Locale = PyRevit.Locale();
                    Assistants.Tidy();
                    return new { version, settings = Settings.Load(), thisPc = Environment.MachineName, assistants = Assistants.List(), launcher = Launcher.IsOn, editors = Editors.View(), links = new { website = Link("website"), github = Link("github"), feedback = Link("feedback"), moreTools = Link("moreTools"), sponsors = Link("sponsors"), kofi = Link("kofi") } };
                case "settings": return Settings.Change(p => p with { Theme = S("theme"), TextSize = S("textSize"), Ai = B("ai"), Assistant = S("assistant"), HideSuggestion = B("hideSuggestion"), Badges = B("badges"), MoreTools = B("moreTools") });
                case "forget": return Settings.Change(p => p with { Recent = [.. p.Recent.Where(r => r.Path != S("path"))] });

                case "open": return PickFolder("Choose a toolbar folder. Its name ends in .extension.") is { } f ? await Open(f) : null;
                case "openPath": return Directory.Exists(S("path")) ? await Open(S("path")) : throw new RefusedException($"This toolbar's folder can't be found: {S("path")}. If it is on the network, check your connection. If it moved, open it again from Home.");
                case "create": return await Create(S("name"));
                case "scripts": return open is null ? null : await Task.Run(() => Scripts(open.Folder));
                case "save": return await Save(J<ToolbarModel>("toolbar"));
                case "restore": return await Restore(S("id"));
                case "pickScript": return PickFile("Choose a file", Filter(S("kind")));
                case "pickPicture": return PickPicture();
                case "showFolder": Start("explorer.exe", $"/select,\"{ScriptOrFolder(S("id"))}\""); return null;
                case "editScript": EditScript(S("id")); return null;
                case "editor": Editors.Choose(S("path")); return Editors.View();
                case "pickEditor": if (PickFile("Choose the program that opens scripts", "Programs|*.exe") is not { } exe) return null; Editors.Choose(exe); return Editors.View();
                case "launcher": await Launcher.Set(B("on")); return null;
                case "tryInRevit": return await TryInRevit(B("on"));

                case "officeChoose": return PickFolder("Choose the shared folder for published toolbars, such as \\\\server\\BIM\\Toolbar.") is { } o ? await UseOffice(o) : null;
                case "office": return office is null ? null : await Task.Run(View);
                case "publish": return await Publish(N("after"), S("note"), S("audience"), J<Dictionary<string, string>>("badges"), a.TryGetProperty("moreTools", out var m) && m.ValueKind == JsonValueKind.Object ? m.Deserialize<MoreTools>(Office.Json) : null);
                case "review": return await Task.Run(() => ToReview().Select(f => new { f.File.Path, f.File.Item, f.File.Change, f.File.Before, f.File.After, f.File.Text, f.File.Key, f.File.Risks, read = f.Seen, f.Test }));
                case "markRead":
                    Marks.Change(m => { foreach (var k in J<List<string>>("keys")) if (B("on")) m.Read[k] = DateTime.UtcNow; else m.Read.Remove(k); });
                    return null;
                case "revitCommands": return await Task.Run(() => OfficeRules.Listed(ShortcutLists()));
                case "canTest": return await PyRevit.CanTest();
                case "allowTests": await PyRevit.AllowTests(B("on")); Settings.Note(B("on") ? "Turned on script tests in pyRevit on this PC." : "Turned off script tests in pyRevit on this PC."); return await PyRevit.CanTest();
                case "test": return await Test(S("id"), S("draft"));
                case "sendToEveryone": return await InOffice(o => { o.SendToEveryone(N("rev")); Settings.Note($"Sent revision {N("rev")} to everyone."); });
                case "rollBack": return await InOffice(o => { var r = o.RollBack(N("rev"), N("after"), Environment.UserName); Settings.Note($"Rolled back to revision {N("rev")}, published as revision {r.Rev}."); });
                case "readRelease": return await Task.Run(() => { var m = Need().Read(N("rev")); Saver.MatchIds(m, Need(open).Model); return m; });
                case "testGroup": return await InOffice(o => o.Change(s => s with { TestPcs = [.. s.TestPcs.Where(p => !p.Equals(S("pc"), StringComparison.OrdinalIgnoreCase)).Concat(B("on") ? [S("pc").Trim().ToUpperInvariant()] : [])] }));
                case "report": return await InOffice(o => o.Change(s => s with { Report = B("on") }));
                case "shareErrors": return await InOffice(o =>
                {
                    o.Change(s => s with { Errors = B("on") });
                    if (!B("on")) o.ClearErrors();
                    Settings.Note(B("on") ? "Turned on button errors for office PCs." : "Turned off button errors and deleted what was shared.");
                });
                case "clearModels": return await InOffice(o => { o.ClearModels(); Settings.Note("Deleted the model health history."); });
                case "removeModels": return await InOffice(o => { var ids = J<List<string>>("ids"); o.RemoveModels(ids); Settings.Note(ids.Count == 1 ? "Removed 1 model from model health." : $"Removed {ids.Count} models from model health."); });
                case "removePcs": return await InOffice(o => { var pcs = J<List<string>>("pcs"); o.RemovePcs(pcs); Settings.Note(pcs.Count == 1 ? "Removed 1 PC from the list." : $"Removed {pcs.Count} PCs from the list."); });
                case "deleteOldFiles": return await InOffice(o => Settings.Note($"Deleted the files of {o.DeleteOldFiles(N("keep"))} old revisions."));
                case "approvePyrevit": return await Approve(S("audience"));
                case "stopPyrevit": return await InOffice(o => { o.Change(s => s with { Pyrevit = null }); Settings.Note("Stopped pyRevit updates for office PCs."); });
                case "setUpScript": return await SetUpScript(B("pyrevit"));

                case "pyrevit": return await Task.Run(PyRevit.Status);
                case "pyrevitNewest": return await PyRevit.LookForNewest(B("again"));
                case "pyrevitInstall": await PyRevit.Install(); Settings.Note("Ran pyRevit's installer."); return await PyRevit.Status();
                case "pyrevitClear": PyRevit.NeedRevitClosed(); await PyRevit.Run("caches", "clear", "--all"); Settings.Note("Cleared pyRevit's temporary files."); return await PyRevit.Status();
                case "pyrevitRemove": await PyRevit.RemoveCopy(S("name")); Settings.Note("Moved an unused copy of pyRevit to the Recycle Bin."); return await PyRevit.Status();
                case "pyrevitExtension": await PyRevit.Run("extensions", B("on") ? "enable" : "disable", S("name")); return await PyRevit.Status();
                case "pyrevitCan":
                    if (S("what") is not ("usercanupdate" or "usercanextend" or "usercanconfig")) throw new RefusedException("Unknown pyRevit setting.");
                    await PyRevit.Run("configs", S("what"), B("on") ? "yes" : "no");
                    return await PyRevit.Status();

                case "ai": return await Task.Run(() => S("task") == "review" ? Assistants.Review(S("tool"), S("brief"), [.. ToReview().Select(f => f.File)]) : Assistants.Start(S("tool"), S("task"), S("brief"), S("kind"), [.. J<List<string>>("ids").Select(i => Path.Combine(Need(open).Folder, Inside(i))).Where(Directory.Exists)]));
                case "aiDraft": return await Task.Run(() => Assistants.Look(S("folder")));
                case "aiAsk": await Services.Ask(S("tool"), S("folder"), S("task"), S("brief")); return await Task.Run(() => Assistants.Look(S("folder")));
                case "aiReferences": return await Task.Run(() => References.List(S("tool")));
                case "aiReference": References.Set(S("tool"), S("id"), B("on")); return References.List(S("tool"));
                case "aiAddLink": References.Add(S("name"), S("address")); return References.List(S("tool"));
                case "aiRemoveLink": References.Remove(S("address")); return References.List(S("tool"));
                case "aiStop": Services.Stop(); return null;
                case "aiService": Services.Set(S("id"), S("address"), S("model"), a.TryGetProperty("key", out var k) ? k.GetString() : null); return Assistants.List();
                case "aiModels": return await Services.Models(S("id"));
                case "log": return Settings.Log();
                case "backups": return open is { } b ? await Task.Run(() => Backups.List(b.Folder, Settings.Backups)) : new List<BackupInfo>();
                case "editing": return await ImHere(B("unsaved"));
                case "stored": return await Task.Run(() => Stored.List(office?.Folder));
                case "showStored": Start("explorer.exe", $"/select,\"{Stored.List(office?.Folder).Find(p => p.Id == S("id"))?.Path ?? throw new RefusedException("That is no longer there.")}\""); return null;
                case "clearStored": return await Task.Run(() => { Stored.Clear(S("id")); return Stored.List(office?.Folder); });
                case "update": return await Update();
                case "products": return await Products();
                case "web": OpenWeb(S("url")); return null;
                default: throw new RefusedException($"This app has no action called {method}.");
            }
        }
        finally { if (alone) turn.Release(); }
    }

    private static Opened Need(Opened? o) => o ?? throw new RefusedException("Open a toolbar first.");
    private Office Need() => office ?? throw new RefusedException("Choose an office folder first.");

    /// <summary>An item's place inside the toolbar, refused if it points anywhere else.</summary>
    private string Inside(string id)
    {
        var root = Need(open).Folder + Path.DirectorySeparatorChar;
        var full = Path.GetFullPath(Path.Combine(root, id));
        return full.StartsWith(root, StringComparison.OrdinalIgnoreCase) ? full[root.Length..] : throw new RefusedException("That is not part of this toolbar.");
    }

    private async Task<Session> Open(string folder)
    {
        open = await Task.Run(() => Saver.Open(folder));
        var known = Settings.Load().Recent.Find(r => r.Path.Equals(open.Folder, StringComparison.OrdinalIgnoreCase));
        office = known?.Office is { Length: > 0 } o ? new(o) : null;
        Remember(known?.Office ?? "");
        return await Show();
    }

    /// <summary>What each button runs right now, because people edit scripts in other programs while the toolbar is open here.</summary>
    private static object Scripts(string folder)
    {
        var m = Reader.Read(Toolbar.Open(folder));
        static IEnumerable<ItemModel> Deep(IEnumerable<ItemModel> items) => items.SelectMany(i => i.IsGroup ? Deep(i.Items.Concat(i.Hidden)) : [i]);
        return new { m.Shared, items = Deep(m.Panels.SelectMany(p => p.Items.Concat(p.Hidden))).Where(i => i.Kind != "separator").ToDictionary(i => i.Id, i => new { i.FileVersion, i.Starter }) };
    }

    private void Remember(string officeFolder)
    {
        var o = Need(open);
        var name = o.Model.Tabs.FirstOrDefault()?.Name ?? Path.GetFileNameWithoutExtension(o.Folder);
        Settings.Change(p => p with { Recent = [new(o.Folder, name, officeFolder), .. p.Recent.Where(r => !r.Path.Equals(o.Folder, StringComparison.OrdinalIgnoreCase)).Take(9)] });
    }

    private Task<Session> Show(Dictionary<string, string>? ids = null)
    {
        var o = Need(open);
        return Task.Run(() => new Session(o.Folder, o.Model, o.Problems, Backups.List(o.Folder, Settings.Backups), Backups.Interrupted(o.Folder, Settings.Backups), office?.Folder ?? "", InRevit(o.Folder), ids));
    }

    private async Task<Session?> Create(string name)
    {
        name = name.Trim();
        if (name == "") throw new RefusedException("Give the toolbar a name.");
        if (PickFolder("Choose where to keep the new toolbar.") is not { } parent) return null;
        var folder = Path.Combine(parent, Saver.FolderName(name).Replace(" ", "") + Rules.Current.Root);
        if (Directory.Exists(folder)) throw new RefusedException($"There is already a folder called {Path.GetFileName(folder)} there.");
        var tab = Path.Combine(folder, Saver.FolderName(name) + Rules.Current.Folders[Rules.Current.Root][0]);
        Directory.CreateDirectory(tab);
        Settings.Note("Created a new toolbar.");
        return await Open(folder);
    }

    private async Task<Session> Save(ToolbarModel toolbar)
    {
        var o = Need(open);
        var saved = await Task.Run(() => Saver.Save(o.Folder, toolbar, o.Structure, Settings.Backups));
        open = saved.Opened;
        Settings.Note("Saved the toolbar. A backup of the earlier version was kept.");
        return await Show(saved.Ids);
    }

    private async Task<Session> Restore(string id)
    {
        var o = Need(open);
        var from = Backups.List(o.Folder, Settings.Backups).Find(b => b.Id == id) ?? throw new RefusedException("That backup is no longer there.");
        open = (await Task.Run(() => Saver.Restore(o.Folder, from.Folder, Settings.Backups))).Opened;
        Settings.Note($"Restored the backup from {from.When:g}.");
        return await Show();
    }

    // Files and folders

    /// <summary>Revit's own lists of commands on this PC, newest Revit first.</summary>
    private static IEnumerable<string> ShortcutLists()
    {
        var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Autodesk\Revit");
        return Directory.Exists(folder) ? Directory.GetDirectories(folder, "Autodesk Revit 20*").OrderDescending().Select(d => Path.Combine(d, "KeyboardShortcuts.xml")).Where(File.Exists) : [];
    }

    private string? PickFolder(string title)
    {
        using var d = new FolderBrowserDialog { Description = title, UseDescriptionForTitle = true };
        return d.ShowDialog(window) == DialogResult.OK ? d.SelectedPath : null;
    }
    private string? PickFile(string title, string filter)
    {
        using var d = new OpenFileDialog { Title = title, Filter = filter };
        return d.ShowDialog(window) == DialogResult.OK ? d.FileName : null;
    }
    private static string Filter(string kind) => kind switch
    {
        "python" => "Python scripts|*.py", "csharp" => "C# scripts|*.cs", "dynamo" => "Dynamo graphs|*.dyn", "file" => "All files|*.*", _ => throw new RefusedException("Unknown kind of file."),
    };
    private string? PickPicture()
    {
        if (PickFile("Choose a PNG picture", "PNG pictures|*.png") is not { } f) return null;
        if (new FileInfo(f).Length > 1_000_000) throw new RefusedException("That picture is over 1 MB. Icons work best at 96 by 96 pixels.");
        return "data:image/png;base64," + Convert.ToBase64String(File.ReadAllBytes(f));
    }
    private string ScriptOrFolder(string id)
    {
        var folder = Path.Combine(Need(open).Folder, Inside(id));
        if (!Directory.Exists(folder)) throw new RefusedException("Save the toolbar first, so this has a folder.");
        return Reader.ScriptOf(folder) ?? folder;
    }
    /// <summary>Always an editor, never "open": opening a .py file can run it.</summary>
    private void EditScript(string id)
    {
        var file = ScriptOrFolder(id);
        if (Path.GetExtension(file).ToLowerInvariant() is not (".py" or ".cs")) throw new RefusedException("There is no script to edit here.");
        Editors.Open(file);
    }
    private static void Start(string file, string arguments) => Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = false })?.Dispose();

    public static void OpenWeb(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == "https") Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true })?.Dispose();
    }

    // This PC's Revit

    public static string ConfigFile => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"pyRevit\pyRevit_config.ini");
    private static string ConfigText()
    {
        return File.Exists(ConfigFile) ? File.ReadAllText(ConfigFile) : "";
    }
    public static bool InRevit(string folder)
    {
        var parent = JsonSerializer.Serialize(Path.GetDirectoryName(folder), Office.Json);
        return Regex.Match(ConfigText(), @"^\s*userextensions\s*=\s*(.*)$", RegexOptions.Multiline).Groups[1].Value.Contains(parent, StringComparison.OrdinalIgnoreCase);
    }
    private async Task<Session> TryInRevit(bool on)
    {
        await PyRevit.Run("extensions", "paths", on ? "add" : "forget", Path.GetDirectoryName(Need(open).Folder)!);
        Settings.Note(on ? "Added this toolbar to pyRevit on this PC." : "Removed this toolbar from pyRevit on this PC.");
        return await Show();
    }

    // The office folder

    private async Task<OfficeView> UseOffice(string folder)
    {
        var o = Need(open);
        if ((Path.GetFullPath(folder) + "\\").StartsWith(o.Folder + "\\", StringComparison.OrdinalIgnoreCase)) throw new RefusedException("Choose a folder outside the toolbar itself.");
        var chosen = new Office(folder);
        var state = await Task.Run(chosen.State);
        if (state.Extension != "" && !state.Extension.Equals(Path.GetFileName(o.Folder), StringComparison.OrdinalIgnoreCase)) throw new RefusedException($"This folder already holds {state.Extension}. Choose a separate folder for this toolbar.");
        office = chosen;
        Remember(chosen.Folder);
        return await Task.Run(View);
    }

    private OfficeView View()
    {
        var o = Need();
        var state = o.State();
        var releases = o.History();
        ToolbarModel? latest = null;
        if (releases.Count > 0)
        {
            latest = o.Read(releases[0].Rev);
            if (open is not null) Saver.MatchIds(latest, open.Model);
        }
        return new(o.Folder, releases, latest, state, o.Pcs(), Environment.MachineName, state.Errors ? o.Errors() : new(0, []), o.Models(), o.WithoutFiles(releases));
    }

    private Task<OfficeView> InOffice(Action<Office> run) => Task.Run(() => { run(Need()); return View(); });

    private Task<OfficeView> Publish(int after, string note, string audience, Dictionary<string, string> badges, MoreTools? moreTools) => Task.Run(() =>
    {
        if (audience is not ("test" or "everyone")) throw new RefusedException("Choose who gets this revision.");
        var files = ToReview();
        if (files.Find(f => !f.Seen) is { } unread) throw new RefusedException($"{unread.Path} changed and has not been read yet. Read it under Scripts to check, then publish.");
        var r = Need().Publish(Need(open).Folder, after, note, audience, Environment.UserName, badges, moreTools, files.Count == 0 ? null : new(files.Count, files.Count(f => f.Test?.State == "passed")));
        Settings.Note($"Published revision {r.Rev} to {(audience == "test" ? "the test group" : "everyone")}.");
        return View();
    });

    /// <summary>Changed code, with what this person has done about each file. Looked at again when publishing, so nothing slips in between.</summary>
    private List<Checked> ToReview()
    {
        if (office is null) return [];
        var marks = Marks.Load();
        return [.. office.ToReview(Need(open).Folder).Select(f => new Checked(f, marks.Read.ContainsKey(f.Key), f.Hash == "" ? null : marks.Tests.GetValueOrDefault(f.Hash)))];
    }

    private async Task<TestResult> Test(string id, string draft)
    {
        var folder = draft == "" ? Path.Combine(Need(open).Folder, Inside(id)) : Assistants.Folder(draft);
        if (!Directory.Exists(folder) || Reader.ScriptOf(folder) is not { } script || Path.GetExtension(script).ToLowerInvariant() is not ".py") throw new RefusedException("Only Python scripts can be tested here.");
        var hash = Folders.Hash(script);
        var result = await PyRevit.Test(script, Need(open).Folder, id.Split('/')[^1].Split('.')[0]);
        if (result.Counts)
        {
            if (Folders.Hash(script) == hash) Marks.Change(m => m.Tests[hash] = result);
            Settings.Note($"Tested a script in Revit. Result: {result.State}.", result.State is "failed" or "undo");
        }
        return result;
    }

    private async Task<OfficeView> Approve(string audience)
    {
        if (audience is not ("test" or "everyone")) throw new RefusedException("Choose who gets this version.");
        var newest = await PyRevit.LookForNewest(false);
        var (file, signer) = await PyRevit.Download(newest.UserUrl, newest.UserSha256, Need().InstallerFolder);
        return await InOffice(o =>
        {
            o.Change(s => s with { Pyrevit = new(newest.Version, Path.GetFileName(file), newest.UserSha256, signer, audience) });
            Settings.Note($"Approved pyRevit {newest.Version} for {(audience == "test" ? "the test group" : "everyone")}.");
        });
    }

    private async Task<string?> SetUpScript(bool withPyRevit)
    {
        (string, string, string)? installer = null;
        if (withPyRevit)
        {
            var n = await PyRevit.LookForNewest(false);
            installer = (n.AdminUrl, n.AdminSha256, n.Version);
        }
        var script = Need().SetUpScript(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "AecToolbarUpdater.exe")), installer);
        using var d = new SaveFileDialog { Title = "Save the set-up script", FileName = "Set up AEC Toolbar.ps1", Filter = "PowerShell scripts|*.ps1" };
        if (d.ShowDialog(window) != DialogResult.OK) return null;
        // Windows PowerShell only reads accented folder names correctly when the file starts with a byte order mark.
        await File.WriteAllTextAsync(d.FileName, script, new UTF8Encoding(true));
        Settings.Note("Made a set-up script for office PCs.");
        return d.FileName;
    }

    // The app itself

    private static readonly JsonElement links = JsonDocument.Parse(typeof(Api).Assembly.GetManifestResourceStream("links.json")!).RootElement.Clone();

    private static string Link(string name) => links.GetProperty(name).GetString() ?? "";

    /// <summary>Looks once a day for a newer version of this app. Nothing about the PC or office is sent.</summary>
    private static async Task<object?> Update()
    {
        var url = Link("updates");
        if (string.IsNullOrEmpty(url) || await Daily(url, "app-newest.json") is not { } text) return null;
        try
        {
            using var r = JsonDocument.Parse(text);
            var newest = r.RootElement.GetProperty("tag_name").GetString()!.TrimStart('v');
            var page = r.RootElement.GetProperty("html_url").GetString()!;
            return PyRevit.Order(newest) > PyRevit.Order(version) && page.StartsWith("https://github.com/") ? new { version = newest, url = page, notes = r.RootElement.GetProperty("body").GetString() ?? "" } : null;
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException) { return null; }
    }

    private static async Task<object?> Products()
    {
        var url = Link("products");
        if (string.IsNullOrEmpty(url) || await Daily(url, "products.json") is not { } text) return null;
        try { return JsonDocument.Parse(text).RootElement.Clone(); } catch (JsonException) { return null; }
    }

    private static async Task<string?> Daily(string url, string name)
    {
        var file = Path.Combine(Settings.Home, name);
        if (File.Exists(file) && DateTime.UtcNow - File.GetLastWriteTimeUtc(file) < TimeSpan.FromDays(1)) return File.ReadAllText(file);
        try
        {
            using var ask = new HttpRequestMessage(HttpMethod.Get, url);
            ask.Headers.UserAgent.ParseAdd("AEC-Toolbar");
            using var answer = await web.SendAsync(ask);
            answer.EnsureSuccessStatusCode();
            var text = await answer.Content.ReadAsStringAsync();
            if (text.Length > 500_000) return null;
            Directory.CreateDirectory(Settings.Home);
            File.WriteAllText(file, text);
            return text;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return File.Exists(file) ? File.ReadAllText(file) : null; }
    }
}

/// <summary>An optional button on the pyRevit tab of this PC that opens the app.</summary>
internal static class Launcher
{
    private static string Home => Path.Combine(Settings.Home, "launcher");
    private static string Bar => Path.Combine(Home, "AECToolbarLauncher" + Rules.Current.Root);
    public static bool IsOn => Directory.Exists(Bar) && Api.InRevit(Bar);

    public static async Task Set(bool on)
    {
        if (!on) { await PyRevit.Run("extensions", "paths", "forget", Home); Saver.TryDelete(Bar); return; }
        var rules = Rules.Current;
        var tab = "pyRevit" + rules.Folders[rules.Root][0];
        var button = Path.Combine(Bar, tab, "AEC Toolbar" + rules.Folders[rules.Folders[rules.Root][0]][0], "AEC Toolbar" + rules.Suffixes["python"]);
        Directory.CreateDirectory(button);
        File.WriteAllText(Path.Combine(button, "script.py"), $"# -*- coding: utf-8 -*-\n__doc__ = \"Opens AEC Toolbar.\"\n__context__ = \"{rules.NoProjectNeeded}\"\nfrom System.Diagnostics import Process\n\nProcess.Start({JsonSerializer.Serialize(Environment.ProcessPath)})\n");
        await PyRevit.Run("extensions", "paths", "add", Home);
    }
}
