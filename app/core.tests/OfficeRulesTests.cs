using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

public sealed class OfficeRulesTests : IDisposable
{
    private readonly string temp = Directory.CreateTempSubdirectory("rules test ").FullName;
    private string Bar => Path.Combine(temp, "HVA.extension");
    private string Hooks => Path.Combine(Bar, "hooks");
    private string FileOf(string id) => Path.Combine(Bar, OfficeRules.PathOf(id));
    private static readonly OfficeRule cad = new("ID_FILE_IMPORT", "Link it instead.\nAsk \"Zoë\" \\ 😀 {{LINK}}", "https://office.example/guide?a=1&b=2", false, true);
    private static readonly OfficeRule inPlace = new("ID_INPLACE_COMPONENT", "No.", "", true, false);

    public OfficeRulesTests()
    {
        var button = Path.Combine(Bar, "HVA.tab", "A.panel", "One.pushbutton");
        Directory.CreateDirectory(button);
        File.WriteAllText(Path.Combine(button, "script.py"), "print(1)");
    }
    public void Dispose() => Directory.Delete(temp, true);

    private Opened Save(params OfficeRule[] rules)
    {
        var o = Saver.Open(Bar);
        o.Model.Rules = [.. rules];
        return Saver.Save(Bar, o.Model, o.Structure, Path.Combine(temp, "backups")).Opened;
    }

    [Fact]
    public void Adds_changes_and_removes_rules_and_nothing_else()
    {
        Assert.Equal([cad, inPlace], Save(cad, inPlace).Model.Rules);
        Assert.True(File.Exists(Path.Combine(Hooks, "command-before-exec[ID_FILE_IMPORT].py")));
        var changed = cad with { Stop = true, Message = "New" };
        Assert.Equal([changed], Save(changed).Model.Rules);
        Assert.False(File.Exists(FileOf(inPlace.Command)));
        Save();
        Assert.False(Directory.Exists(Hooks));
    }

    [Fact]
    public void Leaves_scripts_people_wrote_alone()
    {
        Save(cad);
        File.WriteAllText(Path.Combine(Hooks, "doc-opened.py"), "print(1)");
        File.WriteAllText(FileOf(inPlace.Command), "print('mine')");
        File.AppendAllText(FileOf(cad.Command), "# my change\n");
        var o = Saver.Open(Bar);
        Assert.Empty(o.Model.Rules);
        Assert.Equal(["ID_FILE_IMPORT", "ID_INPLACE_COMPONENT"], o.Model.OwnRules.Order());
        Assert.Throws<RefusedException>(() => Save(inPlace));
        Save(cad with { Command = "ID_PURGE_UNUSED" });
        Save();
        Assert.Equal(3, Directory.GetFiles(Hooks).Length);
        Assert.Equal("print('mine')", File.ReadAllText(FileOf(inPlace.Command)));
    }

    [Theory]
    [InlineData("ID_X1", "")]
    [InlineData("../ID", "")]
    [InlineData("ID_PURGE_UNUSED", "javascript:alert(1)")]
    [InlineData("ID_PURGE_UNUSED", "calc.exe")]
    public void Refuses_what_would_not_work(string command, string link) => Assert.Throws<RefusedException>(() => Save(cad with { Command = command, Link = link }));

    [Fact]
    public void Rules_are_not_listed_as_scripts_to_read()
    {
        var shared = Saver.Open(Bar).Model.Shared;
        Assert.Equal(shared, Save(cad).Model.Shared);
        Assert.Empty(Review.Changes([], Path.Combine(Bar, "hooks", "..")).Where(f => f.Path.StartsWith("hooks")));
        File.AppendAllText(FileOf(cad.Command), "import os");
        Assert.Contains(Review.Changes([], Bar), f => f.Path.StartsWith("hooks"));
    }

    [Fact]
    public void Lists_revits_commands_and_keeps_the_name_of_one_chosen()
    {
        var file = Path.Combine(temp, "KeyboardShortcuts.xml");
        File.WriteAllText(file, """
            <Shortcuts>
              <ShortcutItem CommandName="Additional &#xA;Settings:Detail Level" CommandId="ID_DETAIL_LEVEL" Paths="Manage&gt;Settings; Other" />
              <ShortcutItem CommandName="List: None" CommandId="ID_TEXT_PARA_NONE" />
              <ShortcutItem CommandName="Import &#xA;CAD" CommandId="ID_FILE_IMPORT" Paths="Insert&gt;Import" />
              <ShortcutItem CommandName="Finish" CommandId="ID_LAYERS_DONE" />
              <ShortcutItem CommandName="Stop it" CommandId="ID_SKETCH_CANCEL" />
              <ShortcutItem CommandName="Mine" CommandId="CustomCtrl_%pyRevit%Mine" />
            </Shortcuts>
            """);
        File.WriteAllText(file + "2", "<Shortcuts><Short");
        Assert.Equal([new("ID_DETAIL_LEVEL", "Detail Level", "Manage, Settings"), new("ID_FILE_IMPORT", "Import CAD", "Insert, Import"), new("ID_TEXT_PARA_NONE", "List: None", "")], OfficeRules.Listed([file + "2", Path.Combine(temp, "none.xml"), file]));

        var rule = cad with { Command = "ID_DETAIL_LEVEL", Name = "Detail Level \"é\"" };
        Assert.Equal([rule], Save(rule).Model.Rules);
        Assert.Contains("NAME = u\"Detail Level", File.ReadAllText(FileOf(rule.Command)));
    }

    [Fact]
    public void Model_health_goes_in_and_out_and_respects_own_scripts()
    {
        Opened Health(bool on) { var o = Saver.Open(Bar); o.Model.Health = on; return Saver.Save(Bar, o.Model, o.Structure, Path.Combine(temp, "backups")).Opened; }
        var shared = Saver.Open(Bar).Model.Shared;
        var on = Health(true).Model;
        Assert.True(on.Health);
        Assert.Equal(shared, on.Shared);
        Assert.Equal(2, Directory.GetFiles(Hooks).Length);
        Assert.DoesNotContain(Review.Changes([], Bar), f => f.Path.StartsWith("hooks"));
        Assert.False(Health(false).Model.Health);
        Assert.False(Directory.Exists(Hooks));
        Directory.CreateDirectory(Hooks);
        File.WriteAllText(Path.Combine(Hooks, "doc-saved.py"), "print(1)");
        Assert.True(Saver.Open(Bar).Model.OwnHealth);
        Assert.Throws<RefusedException>(() => Health(true));
        Assert.Equal("print(1)", File.ReadAllText(Path.Combine(Hooks, "doc-saved.py")));
    }

    [Fact]
    public void Every_listed_command_is_one_pyrevit_can_watch() =>
        Assert.All(Rules.Current.OfficeRules.Commands, c => Assert.Matches("^[A-Z_]+$", c.Id));
}
