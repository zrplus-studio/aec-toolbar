using System.Text;
using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

public sealed class SaveTests : IDisposable
{
    private readonly string temp = Directory.CreateTempSubdirectory("ribbon-test-").FullName;
    private string Bar => Path.Combine(temp, "Office.extension");
    private string Backup => Path.Combine(temp, "backups");
    private const string A = "HVA.tab/A.panel";
    private const string B = "HVA.tab/B.panel";
    private const string PanelText = "# Office panel\r\ntitle:\r\n  en_us: \"A\"   # shown in Revit\r\nmystery: [1, two]\r\nlayout:\r\n  # favourites\r\n  - One\r\n  - 'Two[title:Second]'  # renamed for staff\r\n  - '-----'\r\n  - Three\r\n  - Pair";
    private static readonly string Png = "data:image/png;base64," + Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 1, 2, 3]);

    public SaveTests()
    {
        foreach (var n in new[] { "One", "Two", "Three", "Old" }) Button($"{A}/{n}.pushbutton");
        foreach (var n in new[] { "Up", "Down" }) Button($"{A}/Pair.stack/{n}.pushbutton");
        Button($"{B}/Four.pushbutton");
        Put($"{A}/bundle.yaml", PanelText);
        Put($"{A}/Pair.stack/bundle.yaml", "layout:\n- Up\n- Down\n");
        Put("lib/shared.py", "x = 1\n");
        Put("startup.py", "");
    }

    public void Dispose() => Directory.Delete(temp, true);

    private void Button(string at)
    {
        Put($"{at}/script.py", $"print('{at}')\r\n");
        Put($"{at}/notes.xyz", "kept");
    }
    private void Put(string at, string text)
    {
        var f = Path.Combine(Bar, at);
        Directory.CreateDirectory(Path.GetDirectoryName(f)!);
        File.WriteAllBytes(f, Encoding.UTF8.GetBytes(text));
    }
    private string Text(string at) => Encoding.UTF8.GetString(File.ReadAllBytes(Path.Combine(Bar, at)));
    private Dictionary<string, string> Files(string? root = null) => Folders.List(root ?? Bar).Files.ToDictionary(f => f.Key, f => Folders.Hash(f.Value));
    private static PanelModel P(ToolbarModel m, string id) => m.Panels.Single(p => p.Id == id);
    private static ItemModel I(List<ItemModel> from, string name) => from.Single(i => i.Name == name);
    private Saved Edit(Action<ToolbarModel> change)
    {
        var o = Saver.Open(Bar);
        change(o.Model);
        return Saver.Save(Bar, o.Model, o.Structure, Backup);
    }
    private static void Shift(List<ItemModel> from, string name, List<ItemModel> to, int index)
    {
        var i = I(from, name);
        from.Remove(i);
        to.Insert(index, i);
    }
    private IEnumerable<string> Changed(Dictionary<string, string> before)
    {
        var after = Files();
        return before.Keys.Union(after.Keys).Where(k => before.GetValueOrDefault(k) != after.GetValueOrDefault(k)).Order(StringComparer.Ordinal);
    }

    [Fact]
    public void Reads_order_titles_and_hidden_buttons()
    {
        var o = Saver.Open(Bar);
        var a = P(o.Model, A);
        Assert.Equal(["One", "Second", "", "Three", "Pair"], a.Items.Select(i => i.Name));
        Assert.Equal("Old", Assert.Single(a.Hidden).Name);
        Assert.Empty(o.Problems);
    }

    [Fact]
    public void Saving_without_changes_writes_nothing()
    {
        var before = Files();
        Edit(_ => { });
        Assert.Empty(Changed(before));
    }

    [Fact]
    public void Moving_inside_a_panel_moves_one_line()
    {
        var before = Files();
        Edit(m => { var a = P(m, A).Items; Shift(a, "Second", a, 4); });
        Assert.Equal([$"{A}/bundle.yaml"], Changed(before));
        Assert.Equal(PanelText.Replace("  - 'Two[title:Second]'  # renamed for staff\r\n", "") + "\r\n  - 'Two[title:Second]'  # renamed for staff", Text($"{A}/bundle.yaml"));
    }

    [Fact]
    public void Moving_there_and_back_gives_the_same_bytes()
    {
        var before = Files();
        Edit(m => { var a = P(m, A).Items; Shift(a, "Pair", a, 0); });
        Edit(m => { var a = P(m, A).Items; Shift(a, "Pair", a, 4); });
        Assert.Equal(before, Files());
    }

    [Fact]
    public void Moving_to_a_panel_without_a_layout_writes_its_order_down()
    {
        Button($"{B}/Five.pushbutton");
        var s = Edit(m => Shift(P(m, A).Items, "Second", P(m, B).Items, 1));
        Assert.Equal(["Five", "Second", "Four"], P(s.Opened.Model, B).Items.Select(i => i.Name));
        Assert.Contains("- 'Two[title:Second]'  # renamed for staff", Text($"{B}/bundle.yaml"));
        Assert.Equal("kept", Text($"{B}/Two.pushbutton/notes.xyz"));
        Assert.False(Directory.Exists(Path.Combine(Bar, A, "Two.pushbutton")));
        Assert.Equal($"{B}/Two.pushbutton", s.Ids[$"{A}/Two.pushbutton"]);
    }

    [Fact]
    public void Shows_and_hides()
    {
        var s = Edit(m => { var a = P(m, A); Shift(a.Hidden, "Old", a.Items, 2); Shift(a.Items, "One", a.Hidden, 0); });
        Assert.Equal(["Second", "Old", "", "Three", "Pair"], P(s.Opened.Model, A).Items.Select(i => i.Name));
        Assert.Equal("One", Assert.Single(P(s.Opened.Model, A).Hidden).Name);
    }

    [Fact]
    public void Renames_only_the_title()
    {
        Edit(m => { P(m, A).Name = "Sheets \"new\""; I(P(m, A).Items, "Second").Name = "Two again"; I(P(m, A).Items, "One").Tip = "Line one\nC:\\x"; });
        Assert.Contains("  en_us: \"Sheets \\\"new\\\"\"   # shown in Revit\r\nmystery: [1, two]", Text($"{A}/bundle.yaml"));
        var a = P(Saver.Open(Bar).Model, A);
        Assert.Equal("Two again", a.Items[1].Name);
        Assert.Equal("Line one\nC:\\x", a.Items[0].Tip);
        Assert.True(File.Exists(Path.Combine(Bar, A, "Two.pushbutton/script.py")));
    }

    [Theory]
    [InlineData("title: Plain  # c\nz: 1\n", "title: \"New\"  # c\nz: 1\n")]
    [InlineData("a: 1\ntitle: |\n  Two\n  lines\nz: 1\n", "a: 1\ntitle: \"New\"\nz: 1\n")]
    [InlineData("title: >-\n  Folded\n  text", "title: \"New\"")]
    [InlineData("title:\n  fr_fr: Un\n  en_us: 'One' # x\nz: 1", "title:\n  fr_fr: Un\n  en_us: \"New\" # x\nz: 1")]
    [InlineData("author: Me\n", "author: Me\ntitle: \"New\"\n")]
    [InlineData("author: Me", "author: Me\r\ntitle: \"New\"")]
    [InlineData("titles: Been\r\n", "titles: \"New\"\r\n")]
    public void Changes_a_title_however_it_is_written(string before, string after)
    {
        Put($"{A}/One.pushbutton/bundle.yaml", before);
        Edit(m => P(m, A).Items[0].Name = "New");
        Assert.Equal(after, Text($"{A}/One.pushbutton/bundle.yaml"));
    }

    [Fact]
    public void Reads_titles_and_descriptions_from_a_script()
    {
        Put($"{A}/One.pushbutton/script.py", "__title__ = 'From\\nscript'\n__doc__ = \"\"\"What it\ndoes\"\"\"\n");
        var one = P(Saver.Open(Bar).Model, A).Items[0];
        Assert.Equal(("From\nscript", "What it\ndoes"), (one.Name, one.Tip));
        Edit(m => P(m, A).Items[0].Name = "Mine");
        Assert.Equal("Mine", P(Saver.Open(Bar).Model, A).Items[0].Name);
    }

    [Fact]
    public void Adds_every_kind_of_button_a_pulldown_a_stack_and_a_panel()
    {
        var dyn = Path.Combine(temp, "My graph.dyn");
        File.WriteAllText(dyn, "{}");
        var s = Edit(m => m.Panels.Add(new() { Id = "n0", Tab = "HVA.tab", Name = "Office: tools", Items =
        [
            new() { Id = "n1", Kind = "python", Name = "Py/thon", Tip = "Says hi", Icon = Png, IconDark = Png },
            new() { Id = "n2", Kind = "dynamo", Name = "Graph", Source = dyn },
            new() { Id = "n3", Kind = "separator" },
            new() { Id = "n4", Kind = "pulldown", Name = "More", Items = [new() { Id = "n5", Kind = "link", Name = "Manual", Target = "https://intranet.example/a?b=1#c" }] },
            new() { Id = "n6", Kind = "stack", Name = "s", Items = [new() { Id = "n7", Kind = "file", Name = "Folder", Target = @"\\srv\BIM" }, new() { Id = "n8", Kind = "csharp", Name = "Folder" }] },
        ] }));
        var p = s.Opened.Model.Panels.Single(p => p.Name == "Office: tools");
        Assert.Equal("HVA.tab/Office tools.panel", p.Id);
        Assert.Equal(["python", "dynamo", "separator", "pulldown", "stack"], p.Items.Select(i => i.Kind));
        Assert.True(p.Items[0].Starter);
        Assert.Equal(Png, p.Items[0].Icon);
        Assert.Equal("script.dyn", p.Items[1].Target);
        Assert.Equal(["file", "csharp"], p.Items[4].Items.Select(i => i.Kind));
        Assert.Contains("context: \"zero-doc\"", Text("HVA.tab/Office tools.panel/More.pulldown/Manual.urlbutton/bundle.yaml"));
        Assert.Contains("/Folder 2.pushbutton", s.Ids["n8"]);
        Assert.Equal("Folder", p.Items[4].Items[1].Name);
    }

    [Fact]
    public void Moving_next_to_a_button_with_the_same_folder_name_keeps_both()
    {
        Button($"{B}/One.pushbutton");
        var s = Edit(m => Shift(P(m, A).Items, "One", P(m, B).Items, 0));
        Assert.Equal(["One", "Four", "One"], P(s.Opened.Model, B).Items.Select(i => i.Name));
        Assert.Contains(A, Text($"{B}/One 2.pushbutton/script.py"));
        Assert.Contains(B, Text($"{B}/One.pushbutton/script.py"));
    }

    [Fact]
    public void Replaces_a_script_and_takes_a_draft()
    {
        var file = Path.Combine(temp, "better.py");
        File.WriteAllText(file, "print(2)");
        var draft = Directory.CreateDirectory(Path.Combine(temp, "draft")).FullName;
        File.WriteAllText(Path.Combine(draft, "script.py"), "print(3)");
        File.WriteAllText(Path.Combine(draft, "TASK.md"), "notes");
        Edit(m => { P(m, A).Items[0].Source = file; P(m, A).Items[3].Source = draft; });
        Assert.Equal("print(2)", Text($"{A}/One.pushbutton/script.py"));
        Assert.Equal("print(3)", Text($"{A}/Three.pushbutton/script.py"));
        Assert.False(File.Exists(Path.Combine(Bar, A, "Three.pushbutton/TASK.md")));
        Assert.Throws<RefusedException>(() => Edit(m => P(m, A).Items[0].Source = Path.Combine(temp, "x.dyn")));
    }

    [Fact]
    public void Deleting_removes_the_folder_and_its_line_and_a_backup_brings_it_back()
    {
        var before = Files();
        var s = Edit(m => P(m, A).Items.RemoveAt(0));
        Assert.False(Directory.Exists(Path.Combine(Bar, A, "One.pushbutton")));
        Assert.DoesNotContain("- One", Text($"{A}/bundle.yaml"));
        Assert.Equal(before, Files(s.Backup));
        Saver.Restore(Bar, Assert.Single(Backups.List(Bar, Backup)).Folder, Backup);
        Assert.Equal(before, Files());
        Assert.Equal(2, Backups.List(Bar, Backup).Count);
    }

    [Fact]
    public void Renames_and_hides_panels_and_tabs()
    {
        var s = Edit(m => { m.Tabs[0].Name = "New tab"; P(m, B).Off = true; });
        Assert.Equal("New tab.tab", s.Opened.Model.Tabs[0].Id);
        Assert.True(s.Opened.Model.Panels.Single(p => p.Name == "B").Off);
        Assert.Contains("- A", Text("New tab.tab/bundle.yaml"));
    }

    [Fact]
    public void Keeps_a_byte_order_mark_and_unix_line_endings()
    {
        File.WriteAllBytes(Path.Combine(Bar, A, "Pair.stack/bundle.yaml"), [0xEF, 0xBB, 0xBF, .. "layout:\n- Up\n- Down\n"u8]);
        Edit(m => I(P(m, A).Items, "Pair").Items.Reverse());
        Assert.Equal([0xEF, 0xBB, 0xBF, .. "layout:\n- Down\n- Up\n"u8], File.ReadAllBytes(Path.Combine(Bar, A, "Pair.stack/bundle.yaml")));
    }

    [Fact]
    public void Keeps_unknown_folders_misplaced_ones_repeats_and_entries_with_no_folder()
    {
        Put($"{A}/data/table.csv", "1");
        Button($"{A}/Odd.tab");
        Put($"{A}/bundle.yaml", "layout:\n  - One\n  - Gone\n  - One\n  - Three\n  - '>>>>>'\n  - Two\n");
        var before = Files();
        Edit(m => { var a = P(m, A).Items; Shift(a, "Three", a, 0); });
        Assert.Equal([$"{A}/bundle.yaml"], Changed(before));
        Assert.Equal("layout:\n  - Three\n  - One\n  - Gone\n  - One\n  - '>>>>>'\n  - Two\n", Text($"{A}/bundle.yaml"));
    }

    [Theory]
    [InlineData("layout: [One, Two, Three]\n")]
    [InlineData("layout:\n  - One\n  - >-\n    Two\n  - Three\n")]
    [InlineData("layout:\n  - One\n  - Three\nlayout_order:\n  - Three\n")]
    [InlineData("layout:\n  - One\n  - Three\n bad: [\n")]
    public void Refuses_layouts_it_cannot_edit_safely(string yaml)
    {
        Put($"{A}/bundle.yaml", yaml);
        var before = Files();
        Edit(_ => { });
        Assert.Throws<RefusedException>(() => Edit(m => { var a = P(m, A).Items; Shift(a, "Three", a, 0); }));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void Refuses_a_change_made_elsewhere_but_allows_script_edits()
    {
        var o = Saver.Open(Bar);
        Put($"{A}/One.pushbutton/script.py", "print('edited in another program')");
        Shift(P(o.Model, A).Items, "One", P(o.Model, B).Items, 0);
        var s = Saver.Save(Bar, o.Model, o.Structure, Backup);
        Assert.Contains("another program", Text($"{B}/One.pushbutton/script.py"));
        Put($"{A}/bundle.yaml", Text($"{A}/bundle.yaml") + "\r\n# edited by someone else");
        var before = Files();
        P(s.Opened.Model, B).Name = "x";
        Assert.Throws<RefusedException>(() => Saver.Save(Bar, s.Opened.Model, s.Opened.Structure, Backup));
        Assert.Equal(before, Files());
    }

    [Fact]
    public void Puts_everything_back_when_windows_blocks_a_file()
    {
        var before = Files();
        using (File.Open(Path.Combine(Bar, A, "One.pushbutton/script.py"), FileMode.Open, FileAccess.Read, FileShare.Read))
            Assert.Throws<RefusedException>(() => Edit(m => { Shift(P(m, A).Items, "One", P(m, B).Items, 0); P(m, A).Name = "Other"; }));
        Assert.Equal(before, Files());
        Assert.Null(Backups.Interrupted(Bar, Backup));
    }

    [Fact]
    public void Refuses_to_make_hidden_buttons_appear_or_place_a_button_twice()
    {
        Assert.Throws<RefusedException>(() => Edit(m => { var a = P(m, A); a.Hidden.AddRange(a.Items.Where(i => i.Kind != "separator")); a.Items.Clear(); }));
        Assert.Throws<RefusedException>(() => Edit(m => P(m, B).Items.Add(P(m, A).Items[0])));
    }

    [Fact]
    public void Follows_moved_buttons_between_versions_and_notices_changed_content()
    {
        var old = Saver.Open(Bar).Model;
        var s = Edit(m => Shift(P(m, A).Items, "One", P(m, B).Items, 0));
        Saver.MatchIds(old, s.Opened.Model);
        Assert.Equal($"{B}/One.pushbutton", P(old, A).Items[0].Id);
        Assert.Equal(old.Shared, s.Opened.Model.Shared);
        Put("lib/shared.py", "x = 2\n");
        Assert.NotEqual(old.Shared, Saver.Open(Bar).Model.Shared);
    }

    [Fact]
    public void Leaves_git_alone()
    {
        Put(".git/config", "x");
        var s = Edit(m => P(m, A).Name = "x");
        Assert.Equal("x", Text(".git/config"));
        Assert.False(Directory.Exists(Path.Combine(s.Backup, ".git")));
    }
}
