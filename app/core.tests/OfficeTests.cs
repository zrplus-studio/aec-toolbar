using System.Diagnostics;
using System.Text.Json;
using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

/// <summary>Publishes to a folder and runs the real updater against it, with this PC's own settings kept out of the way.</summary>
public sealed class OfficeTests : IDisposable
{
    private readonly string temp = Directory.CreateTempSubdirectory("office test ").FullName;
    private string Bar => Path.Combine(temp, "HVA.extension");
    private string Home => Path.Combine(temp, "pc");
    private string Installed => Path.Combine(Home, "toolbars", "HVA.extension");
    private string Script => Path.Combine(Bar, "HVA.tab", "A.panel", "One.pushbutton", "script.py");
    private readonly Office office;

    public OfficeTests()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Script)!);
        File.WriteAllText(Script, "print(1)");
        Directory.CreateDirectory(Path.Combine(temp, "share"));
        office = new(Path.Combine(temp, "share"));
        File.WriteAllText(Path.Combine(temp, "cli.cmd"), "@echo %* >> \"%~dp0cli.txt\"\r\n");
    }
    public void Dispose() => Directory.Delete(temp, true);

    private Release Publish(int after, string audience = "everyone", Dictionary<string, string>? badges = null, MoreTools? more = null) => office.Publish(Bar, after, "note", audience, "Zed", badges ?? [], more);

    private PcStatus? SignIn(string pyrevit = "7.2.0.1+2")
    {
        var exe = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../updater/bin/Debug/net48/AecToolbarUpdater.exe"));
        var start = new ProcessStartInfo(exe) { UseShellExecute = false };
        start.ArgumentList.Add(office.Folder);
        start.ArgumentList.Add("--once");
        start.Environment["AEC_TOOLBAR_HOME"] = Home;
        start.Environment["AEC_TOOLBAR_PYREVIT"] = pyrevit;
        start.Environment["AEC_TOOLBAR_CONFIG"] = Path.Combine(temp, "config.ini");
        start.Environment["AEC_TOOLBAR_CLI"] = Path.Combine(temp, "cli.cmd");
        using var p = Process.Start(start)!;
        Assert.True(p.WaitForExit(30_000));
        return office.Pcs().SingleOrDefault();
    }
    private string OnPc() => File.ReadAllText(Path.Combine(Installed, "HVA.tab", "A.panel", "One.pushbutton", "script.py"));

    [Fact]
    public void Publishes_updates_a_pc_and_rolls_back()
    {
        if (Process.GetProcessesByName("Revit").Length > 0) Assert.Skip("Revit is open, and the updater waits for it to close.");
        Assert.Equal(1, Publish(0).Rev);
        Assert.Equal((1, ""), (SignIn()!.Rev, office.Pcs()[0].Error));
        Assert.Contains($"extensions paths add \"{Path.Combine(Home, "toolbars")}\"", File.ReadAllText(Path.Combine(temp, "cli.txt")));

        File.WriteAllText(Script, "print(2)");
        File.WriteAllText(Path.Combine(Bar, "extra.txt"), "");
        Publish(1);
        Assert.Equal(2, SignIn()!.Rev);
        Assert.Equal("print(2)", OnPc());

        Assert.Equal((3, "Rolled back to revision 1."), (office.RollBack(1, 2, "Zed").Rev, office.History()[0].Note));
        SignIn();
        Assert.Equal("print(1)", OnPc());
        Assert.False(File.Exists(Path.Combine(Installed, "extra.txt")));
        Assert.Equal("print(2)", File.ReadAllText(Script));
    }

    private string Notes => Path.Combine(Home, "button-errors");
    private string Cli => Path.Combine(temp, "cli.txt");
    private void Config(string folder, bool active, string server = "") => File.WriteAllText(Path.Combine(temp, "config.ini"), $"[core]\nactive = true\n[telemetry]\nactive = {(active ? "true" : "false")}\ntelemetry_file_dir = {JsonSerializer.Serialize(folder)}\ntelemetry_server_url = \"{server}\"\n[other]\nactive = false\n");
    private object Record(string script, int code, string message = "", string at = "") => new
    {
        timestamp = at == "" ? DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.ffffK") : at, username = "jo.bloggs", host_user = @"OFFICE\jbloggs", revit = "2026", docname = "Smith House.rvt", docpath = @"P:\1234 Smith House\Smith House.rvt",
        scriptpath = script, resultcode = code, trace = new { message },
    };

    [Fact]
    public void Shares_failing_buttons_without_names()
    {
        if (Process.GetProcessesByName("Revit").Length > 0) Assert.Skip("Revit is open, and the updater waits for it to close.");
        Publish(0);
        Config("", false);
        SignIn();
        Assert.False(Directory.Exists(Notes));
        Assert.DoesNotContain("telemetry", File.ReadAllText(Cli));

        office.Change(s => s with { Errors = true });
        SignIn();
        Assert.Contains($"configs telemetry file \"{Notes}\"", File.ReadAllText(Cli));
        Assert.Contains("configs telemetry enable", File.ReadAllText(Cli));
        Config(Notes, true);

        var script = Path.Combine(Installed, "HVA.tab", "A.panel", "One.pushbutton", "script.py");
        string Trace(int id) => $"Traceback (most recent call last):\n  File \"{script}\", line 3, in <module>\n  File \"C:\\Program Files\\pyRevit-Master\\pyrevitlib\\pyrevit\\forms.py\", line 9\nValueError: Element {id} in Smith House by jbloggs, see P:\\1234 Smith House\\x y.txt or jo@smith.com\nMicrosoft.Scripting.Trouble: jbloggs\n   at Something()";
        File.WriteAllText(Path.Combine(Notes, "pyRevit_2026_a_telemetry.json"), JsonSerializer.Serialize(new[] { Record(script, 2, Trace(11)), Record(script, 2, Trace(22)), Record(script, 0), Record(script, 1), Record(@"C:\Other.extension\script.py", 2, "secret") }));
        File.WriteAllText(Path.Combine(Notes, "pyRevit_2026_b_telemetry.json"), "[{");
        Assert.Equal("", SignIn()!.Error);

        var file = Assert.Single(Directory.GetFiles(Path.Combine(office.StatusFolder, "errors")));
        var all = File.ReadAllText(file);
        foreach (var no in new[] { "bloggs", "Smith", "1234", "secret", Environment.MachineName, Environment.UserName, "Microsoft" }) Assert.DoesNotContain(no, all, StringComparison.OrdinalIgnoreCase);
        var found = office.Errors();
        var e = Assert.Single(found.Errors);
        Assert.Equal((1, "HVA.tab/A.panel/One.pushbutton", 2, 1, 4, 1), (found.Pcs, e.Button, e.Count, e.Pcs, e.Runs, e.Rev));
        Assert.StartsWith("ValueError: Element", e.What);
        Assert.Contains("One.pushbutton\\script.py\", line 3", e.Text);
        Assert.Contains("pyrevitlib\\pyrevit\\forms.py", e.Text);

        // The same fault in the next revision is listed under that one, and the old day keeps its own.
        File.WriteAllText(Script, "print(2)");
        Publish(1);
        SignIn();
        File.WriteAllText(Path.Combine(Notes, "pyRevit_2026_c_telemetry.json"), JsonSerializer.Serialize(new[] { Record(script, 2, Trace(3)) }));
        SignIn();
        Assert.Equal((3, 2), (office.Errors().Errors[0].Count, office.Errors().Errors[0].Rev));

        office.Change(s => s with { Errors = false });
        SignIn();
        Assert.Contains("configs telemetry disable", File.ReadAllText(Cli));
        Assert.False(Directory.Exists(Notes));
        Assert.Empty(Directory.GetFiles(Path.Combine(office.StatusFolder, "errors")));
        Assert.Equal(2, office.Pcs()[0].Rev);
    }

    [Fact]
    public void Joins_model_health_from_every_pc()
    {
        Publish(0);
        var mine = Path.Combine(Home, "model-health");
        Directory.CreateDirectory(mine);
        var id = new string('a', 24);
        void Look(string file, string at, int warnings, string name = "Tower") => File.WriteAllText(Path.Combine(mine, file), JsonSerializer.Serialize(new { model = id, name, at, revit = "2026", size = 3_000_000_000, warnings, cadImports = (int?)null }));
        Look("1.json", "2026-12-01T09:00:00Z", 5);
        Look("2.json", "2026-12-01T17:00:00Z", 7);
        File.WriteAllText(Path.Combine(mine, "bad.json"), "[");
        File.WriteAllText(Path.Combine(mine, id + ".last"), "2026-12-01 quick");
        SignIn();
        Look("3.json", "2026-12-02T09:00:00Z", 9);
        SignIn();
        Assert.Equal([id + ".last"], Directory.GetFiles(mine).Select(Path.GetFileName));
        var models = Path.Combine(office.StatusFolder, "models");
        File.WriteAllText(Path.Combine(models, "other.json"), JsonSerializer.Serialize(new { model = id, name = "Tower B", points = new[] { new { at = "2026-12-02T18:00:00Z", revit = "2026", warnings = 11 } } }));
        var m = Assert.Single(office.Models());
        Assert.Equal(("Tower B", 2), (m.Name, m.Points.Count));
        Assert.Equal([7, 11], m.Points.Select(p => p.Warnings));
        Assert.Equal((3_000_000_000, null), (m.Points[0].Size, m.Points[0].CadImports));
        office.ClearModels();
        Assert.Empty(office.Models());
    }

    [Fact]
    public void Leaves_an_offices_own_usage_records_alone()
    {
        Publish(0);
        office.Change(s => s with { Errors = true });
        foreach (var (folder, server) in new[] { ("", "http://server/api"), (@"D:\records", "") })
        {
            Config(folder, false, server);
            SignIn();
            Assert.DoesNotContain("telemetry", File.ReadAllText(Cli));
        }
    }

    [Fact]
    public void Test_versions_only_reach_test_pcs()
    {
        if (Process.GetProcessesByName("Revit").Length > 0) Assert.Skip("Revit is open, and the updater waits for it to close.");
        Publish(0);
        File.WriteAllText(Script, "print(2)");
        Publish(1, "test");
        Assert.Equal(1, SignIn()!.Rev);
        office.Change(s => s with { TestPcs = [Environment.MachineName.ToLowerInvariant()] });
        Assert.Equal(2, SignIn()!.Rev);
        office.Change(s => s with { TestPcs = [] });
        Assert.Equal("everyone", office.SendToEveryone(2).Audience);
        Assert.Equal(2, office.State().Everyone!.Rev);
    }

    [Fact]
    public void Keeps_the_old_toolbar_when_something_is_wrong()
    {
        if (Process.GetProcessesByName("Revit").Length > 0) Assert.Skip("Revit is open, and the updater waits for it to close.");
        Publish(0);
        SignIn();
        File.WriteAllText(Script, "print(2)");
        Publish(1);
        File.AppendAllText(Path.Combine(office.Folder, "releases", "0002.zip"), "x");
        var pc = SignIn()!;
        Assert.Equal(1, pc.Rev);
        Assert.Contains("did not arrive complete", pc.Error);
        Assert.Equal("print(1)", OnPc());
        Assert.Contains("not installed", SignIn("none")!.Error);
        var old = SignIn("7.1.0")!;
        Assert.Equal((1, "", "7.1.0"), (old.Rev, old.Error, old.Pyrevit));
        Assert.Throws<RefusedException>(() => office.Read(2));
    }

    [Fact]
    public void Refuses_a_pyrevit_installer_that_is_not_signed()
    {
        Publish(0);
        Directory.CreateDirectory(office.InstallerFolder);
        var fake = Path.Combine(office.InstallerFolder, "fake.exe");
        File.WriteAllText(fake, "MZ");
        office.Change(s => s with { Pyrevit = new("9.0.0", "fake.exe", Folders.Hash(fake), "Jean-Marc Couffin", "everyone") });
        var pc = SignIn()!;
        if (Process.GetProcessesByName("Revit").Length == 0) Assert.Contains("not signed", pc.Error);
        Assert.False(File.Exists(Path.Combine(Home, "pyrevit-setup.exe")));
    }

    [Fact]
    public void Reports_nothing_when_status_is_off()
    {
        Publish(0);
        office.Change(s => s with { Report = false });
        Assert.Null(SignIn());
    }

    [Fact]
    public void Adds_badges_and_more_tools_to_the_published_copy_only()
    {
        var before = Folders.Fingerprint(Bar);
        var png = "data:image/png;base64," + Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47]);
        Publish(0, badges: new() { ["HVA.tab/A.panel/One.pushbutton"] = "new", ["../../share"] = "new" }, more: new("https://example.com/tools", png, png));
        Assert.Equal(before, Folders.Fingerprint(Bar));
        var got = office.Extract(1, Path.Combine(temp, "x"));
        Assert.Contains("highlight: \"new\"", File.ReadAllText(Path.Combine(got, "HVA.tab", "A.panel", "One.pushbutton", "bundle.yaml")));
        Assert.Contains("https://example.com/tools", File.ReadAllText(Path.Combine(got, "HVA.tab", "More tools.panel", "More tools.urlbutton", "bundle.yaml")));
        Assert.Equal(["HVA.tab/A.panel"], office.Read(1).Panels.Select(p => p.Id));
        Assert.Equal(Saver.Open(Bar).Model.Panels[0].Items[0].FileVersion, office.Read(1).Panels[0].Items[0].FileVersion);
    }

    [Fact]
    public void Refuses_when_someone_else_published_or_the_folder_holds_another_toolbar()
    {
        Publish(0);
        Assert.Throws<RefusedException>(() => Publish(0));
        var other = Path.Combine(temp, "Other.extension");
        Folders.Copy(Bar, other);
        Assert.Throws<RefusedException>(() => office.Publish(other, 1, "", "test", "", new Dictionary<string, string>(), null));
        using (new FileStream(Path.Combine(office.Folder, "publishing.lock"), FileMode.Create, FileAccess.ReadWrite, FileShare.None))
            Assert.Throws<RefusedException>(() => Publish(1));
        Assert.Single(office.History());
    }

    [Fact]
    public void Shows_who_else_has_the_toolbar_open()
    {
        List<Colleague> Here(string who, string pc, bool unsaved = false, string bar = "HVA.extension") => Editing.Here(office.Folder, Editing.App(who, pc, "x"), bar, who, pc, unsaved);
        Assert.Empty(Here("Maya", "A"));
        Assert.Empty(Here("Maya", "A"));
        Assert.Equal([new Colleague("Maya", "A", false, false)], Here("Tom", "B", unsaved: true));
        Assert.Equal([new Colleague("Tom", "B", true, false)], Here("Maya", "A"));
        Assert.True(Here("maya", "C").Single(c => c.Pc == "A").Me);
        Assert.Empty(Here("Ann", "D", bar: "Other.extension"));
        // A note left by a crash is ignored, then deleted.
        var tom = Path.Combine(Editing.FolderIn(office.Folder), Editing.App("Tom", "B", "x") + ".json");
        File.SetLastWriteTimeUtc(tom, DateTime.UtcNow.AddMinutes(-10));
        Editing.Leave(office.Folder, Editing.App("maya", "C", "x"));
        Assert.Empty(Here("Maya", "A"));
        File.SetLastWriteTimeUtc(tom, DateTime.UtcNow.AddDays(-2));
        Here("Maya", "A");
        Assert.False(File.Exists(tom));
        Assert.Empty(Editing.Here(Path.Combine(temp, "gone"), "x", "HVA.extension", "Maya", "A", false));
        Assert.False(Directory.Exists(Path.Combine(temp, "gone")));
    }

    [Fact]
    public void Removes_only_the_models_and_pcs_named()
    {
        var models = Directory.CreateDirectory(Path.Combine(office.StatusFolder, "models")).FullName;
        void Model(string id, string pc) => File.WriteAllText(Path.Combine(models, $"{id}-{pc}.json"), JsonSerializer.Serialize(new { model = id, name = "M " + id, points = new[] { new { at = "2026-01-02T10:00:00Z", revit = "2026", warnings = 3 } } }));
        Model("aaa", "1"); Model("aaa", "2"); Model("bbb", "1");
        File.WriteAllText(Path.Combine(models, "half.json"), "{\"model\": \"aaa");
        void Pc(string name) => File.WriteAllText(Path.Combine(office.StatusFolder, name + ".json"), JsonSerializer.Serialize(new { pc = name, rev = 1, seen = DateTime.UtcNow }));
        Pc("OLD-1"); Pc("DESK-2");
        office.Change(s => s with { TestPcs = ["OLD-1", "DESK-2"] });

        office.RemoveModels(["aaa", "..\\DESK-2"]);
        office.RemovePcs(["old-1", "..\\current"]);
        Assert.Equal(["bbb"], office.Models().Select(m => m.Id));
        Assert.Equal(["DESK-2"], office.Pcs().Select(p => p.Pc));
        Assert.Equal(["DESK-2"], office.State().TestPcs);
    }

    [Fact]
    public void Deletes_old_files_but_never_a_version_in_use()
    {
        Publish(0);
        for (var i = 1; i < 6; i++) Publish(i, "test");
        // Everyone is on 1 and the test group is on 6.
        Assert.Equal(3, office.DeleteOldFiles(2));
        Assert.Equal([4, 3, 2], office.WithoutFiles(office.History()));
        Assert.Equal(6, office.History().Count);
        Assert.Contains("deleted", Assert.Throws<RefusedException>(() => office.RollBack(3, 6, "Zed")).Message);
        Assert.Equal(7, office.RollBack(1, 6, "Zed").Rev);
        Assert.Equal(8, Publish(7).Rev);
        Assert.Equal(0, new Office(office.Folder).DeleteOldFiles(100));
    }

    [Fact]
    public void Keeps_the_newest_backup_of_each_toolbar()
    {
        var backups = Path.Combine(temp, "backups");
        var other = Path.Combine(temp, "Other.extension");
        Folders.Copy(Bar, other);
        Backups.Create(Bar, backups); Backups.Create(Bar, backups);
        var last = Backups.Create(Bar, backups);
        var unfinished = Backups.Create(other, backups); Backups.Create(other, backups);
        File.WriteAllText(Path.Combine(Path.GetDirectoryName(Path.GetDirectoryName(unfinished))!, "saving.txt"), "x");
        Assert.Equal(2, Backups.KeepNewest(backups));
        Assert.Equal([last], Backups.List(Bar, backups).Select(b => b.Folder));
        Assert.Equal(2, Backups.List(other, backups).Count);
    }

    [Fact]
    public void Set_up_script_is_valid_and_carries_the_updater()
    {
        var o = new Office(Path.Combine(temp, "O'Brien $(x) share"));
        var script = o.SetUpScript([1, 2, 3], ("https://example.com/a.exe", "abc", "7.2.0"));
        var file = Path.Combine(temp, "setup.ps1");
        File.WriteAllText(file, script);
        Assert.DoesNotContain("{{", script);
        Assert.Contains("O''Brien $(x) share'", script);
        using var p = Process.Start(new ProcessStartInfo("powershell.exe", ["-NoProfile", "-Command", $"$e=$null; [void][Management.Automation.Language.Parser]::ParseFile('{file.Replace("'", "''")}',[ref]$null,[ref]$e); $e.Count"]) { RedirectStandardOutput = true })!;
        Assert.Equal("0", p.StandardOutput.ReadToEnd().Trim());
    }
}
