using System.Text;
using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

public sealed class ReviewTests : IDisposable
{
    private readonly string bar = Directory.CreateTempSubdirectory("review test ").FullName;
    public void Dispose() => Directory.Delete(bar, true);

    private void Put(string path, string text)
    {
        var f = Path.Combine(bar, path);
        Directory.CreateDirectory(Path.GetDirectoryName(f)!);
        File.WriteAllText(f, text);
    }
    private Dictionary<string, byte[]> Now()
    {
        var zip = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".zip");
        try { System.IO.Compression.ZipFile.CreateFromDirectory(bar, zip); return Review.FromZip(zip); } finally { File.Delete(zip); }
    }

    [Fact]
    public void Lists_code_that_changed_and_nothing_else()
    {
        Put("T.tab/A.panel/One.pushbutton/script.py", "print(1)");
        Put("T.tab/A.panel/Two.pushbutton/script.py", "print(2)");
        Put("T.tab/A.panel/Two.pushbutton/old.py", "x");
        Put("T.tab/A.panel/Gone.pushbutton/script.py", "x");
        Put("lib/shared.py", "a = 1\n");
        var before = Now();
        Assert.Empty(Review.Changes(before, bar));

        Put("T.tab/A.panel/One.pushbutton/bundle.yaml", "title: x");
        Put("T.tab/A.panel/Two.pushbutton/script.py", "print(3)");
        File.Delete(Path.Combine(bar, "T.tab/A.panel/Two.pushbutton/old.py"));
        Directory.Delete(Path.Combine(bar, "T.tab/A.panel/Gone.pushbutton"), true);
        Put("lib/shared.py", "a = 2\n");
        Put("hooks/doc-opened.py", "x");
        Put("lib/tool.dll", "MZ\0");

        var all = Review.Changes(before, bar);
        Assert.Equal(["hooks/doc-opened.py added ", "lib/shared.py changed ", "lib/tool.dll added ", "T.tab/A.panel/Two.pushbutton/script.py changed T.tab/A.panel/Two.pushbutton", "T.tab/A.panel/Two.pushbutton/old.py removed T.tab/A.panel/Two.pushbutton"], all.Select(c => $"{c.Path} {c.Change} {c.Item}"));
        Assert.Equal(("print(2)", "print(3)"), (all[3].Before, all[3].After));
        Assert.False(all[2].Text);
    }

    [Fact]
    public void A_moved_button_is_compared_with_where_it_was()
    {
        Put("T.tab/A.panel/One.pushbutton/script.py", "print(1)");
        Put("T.tab/A.panel/Two.pushbutton/script.py", "print(2)");
        var before = Now();
        Directory.CreateDirectory(Path.Combine(bar, "T.tab/B.panel"));
        foreach (var n in new[] { "One", "Two" }) Directory.Move(Path.Combine(bar, $"T.tab/A.panel/{n}.pushbutton"), Path.Combine(bar, $"T.tab/B.panel/{n}.pushbutton"));
        Put("T.tab/B.panel/Two.pushbutton/script.py", "print(3)");
        var one = Assert.Single(Review.Changes(before, bar));
        Assert.Equal(("T.tab/B.panel/Two.pushbutton/script.py", "changed", "print(2)"), (one.Path, one.Change, one.Before));
    }

    [Fact]
    public void Reading_a_change_does_not_count_for_the_next_one()
    {
        Put("lib/a.py", "1");
        var before = Now();
        Put("lib/a.py", "2");
        var first = Review.Changes(before, bar)[0];
        Assert.Equal(first.Key, Review.Changes(before, bar)[0].Key);
        Put("lib/a.py", "3");
        Assert.NotEqual(first.Key, Review.Changes(before, bar)[0].Key);
    }

    [Theory]
    [InlineData("doc.Delete(id)", "Deletes things")]
    [InlineData("revit.doc.Save()", "Saves or")]
    [InlineData("os.remove(f)", "Deletes or moves files")]
    [InlineData("import subprocess", "Starts another program")]
    [InlineData("import urllib2", "Uses the internet")]
    [InlineData("exec(text)", "Runs code from")]
    [InlineData("API_KEY = 'abc'", "May contain a password")]
    [InlineData("# doc.Delete(id)", null)]
    [InlineData("cmd.Execute(data)", null)]
    [InlineData("config.save_changes()", null)]
    [InlineData("re.compile(x)", null)]
    [InlineData("key = 'abc'", null)]
    public void Points_at_risky_lines(string line, string? says)
    {
        var found = Review.RisksIn("x = 1\n" + line);
        if (says is null) Assert.Empty(found);
        else { Assert.StartsWith(says, Assert.Single(found).Text); Assert.Equal([2], found[0].Lines); Assert.True(found[0].New); }
        Assert.All(Review.RisksIn(line, line), r => Assert.False(r.New));
    }

    [Theory]
    [InlineData("#! python3\n", "", true)]
    [InlineData("import os\n", "", false)]
    [InlineData("import os\n", "engine:\n  type: cpython\n", true)]
    [InlineData("#! python3\n", "engine:\n  type: ironpython\n", false)]
    public void Knows_which_python_runs_a_script(string script, string bundle, bool cpython)
    {
        Put("b/script.py", script);
        if (bundle != "") Put("b/bundle.yaml", bundle);
        Assert.Equal(cpython, Review.UsesCPython(Path.Combine(bar, "b/script.py")));
    }
}
