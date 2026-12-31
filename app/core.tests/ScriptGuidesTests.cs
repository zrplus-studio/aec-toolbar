using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

public sealed class ScriptGuidesTests : IDisposable
{
    private readonly string root = Directory.CreateTempSubdirectory("guides").FullName;
    public void Dispose() => Directory.Delete(root, true);

    private string Library()
    {
        void Put(string path) { var f = Path.Combine(root, "lib", path); Directory.CreateDirectory(Path.GetDirectoryName(f)!); File.WriteAllText(f, "text of " + path); }
        var g = Rules.Current.Guides;
        foreach (var f in g.LeaveOut.Concat(g.Always.Select(a => a.File)).Concat(g.Topics.Select(t => t.File))) Put(g.Folder + "/" + f);
        foreach (var f in g.Library) Put(f);
        return Path.Combine(root, "lib");
    }

    [Fact]
    public void Adds_the_guides_that_fit_the_request()
    {
        var sent = ScriptGuides.For(Library(), "Renumber the selected sheets", true, true, true);
        Assert.Contains("api-names.md", sent);
        Assert.Contains("pyrevit-library/SKILL.md", sent);
        Assert.Contains("drawings/SKILL.md", sent);
        Assert.DoesNotContain("modeling/SKILL.md", sent);
    }

    [Fact]
    public void Sends_only_the_main_guides_to_a_model_on_this_pc() => Assert.DoesNotContain("drawings", ScriptGuides.For(Library(), "Renumber the selected sheets", true, false, true));

    [Fact]
    public void Leaves_the_Python_library_out_for_csharp()
    {
        var sent = ScriptGuides.For(Library(), "Count things", true, true, false);
        Assert.Contains("api-names.md", sent);
        Assert.DoesNotContain("pyrevit-library", sent);
    }

    [Fact]
    public void Copies_guides_and_library_but_not_the_live_session_instructions()
    {
        var to = Path.Combine(root, "draft");
        Assert.True(ScriptGuides.CopyTo(Library(), to, true, true, true));
        Assert.True(File.Exists(Path.Combine(to, "views", "SKILL.md")));
        Assert.True(File.Exists(Path.Combine(to, "library", "pyrevit", "script.py")));
        Assert.False(File.Exists(Path.Combine(to, "INSTRUCTIONS.md")));
    }

    [Fact]
    public void Does_without_them_on_an_older_pyRevit()
    {
        Assert.False(ScriptGuides.CopyTo(root, Path.Combine(root, "draft"), true, true, true));
        Assert.Equal("", ScriptGuides.For(root, "sheets", true, true, true));
    }

    [Fact]
    public void Copies_only_what_is_switched_on()
    {
        var to = Path.Combine(root, "draft");
        Assert.True(ScriptGuides.CopyTo(Library(), to, false, false, true));
        Assert.Equal(["library"], Directory.GetFileSystemEntries(to).Select(Path.GetFileName));
        Assert.Equal("", ScriptGuides.For(Library(), "Renumber the sheets", false, false, true));
    }
}
