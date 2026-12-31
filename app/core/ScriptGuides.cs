using System.Text;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>pyRevit's own guides for AI tools, as installed on this PC, so they match the pyRevit the scripts run on.</summary>
public static class ScriptGuides
{
    /// <summary>Copies the guides, and the parts of pyRevit's library they describe, for tools that can open files.</summary>
    /// <param name="library">pyRevit's Python library, which the paths in the rules start from.</param>
    /// <param name="main">Include the guides every script needs.</param>
    /// <param name="topics">Include the rest of the guides.</param>
    /// <param name="code">Include the parts of the library.</param>
    public static bool CopyTo(string library, string folder, bool main, bool topics, bool code)
    {
        var guides = Path.Combine(library, Rules.Current.Guides.Folder);
        if (!AreIn(library)) return false;
        foreach (var g in Directory.GetFiles(guides, "*.md", SearchOption.AllDirectories))
            if (!Rules.Current.Guides.LeaveOut.Contains(Named(guides, g)) && (Rules.Current.Guides.Always.Any(a => a.File == Named(guides, g)) ? main : topics)) Copy(g, Path.Combine(folder, Named(guides, g)));
        foreach (var l in Rules.Current.Guides.Library)
            if (code && File.Exists(Path.Combine(library, l))) Copy(Path.Combine(library, l), Path.Combine(folder, "library", l));
        return true;

        static void Copy(string from, string to)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(to)!);
            File.Copy(from, to, true);
        }
    }

    /// <summary>The guides to put in the request itself, for models that can't open files. Empty if this pyRevit has none.</summary>
    /// <param name="request">What was asked. It decides which guides are added to the ones always sent.</param>
    /// <param name="main">Include the guides every script needs.</param>
    /// <param name="topics">Include up to three that fit the request.</param>
    /// <param name="python">The scripts include Python. pyRevit's library can't be used from C#.</param>
    public static string For(string library, string request, bool main, bool topics, bool python)
    {
        var rules = Rules.Current.Guides;
        var guides = Path.Combine(library, rules.Folder);
        var names = rules.Always.Where(g => main && (python || !g.PythonOnly)).Select(g => g.File);
        if (topics) names = names.Concat(rules.Topics.Where(t => Regex.IsMatch(request, t.Find, RegexOptions.IgnoreCase)).Take(3).Select(t => t.File));
        var all = new StringBuilder();
        foreach (var n in names)
            if (Path.Combine(guides, n) is var f && File.Exists(f)) all.Append($"Guide: {n}\n\n{File.ReadAllText(f).Trim()}\n\n");
        return all.ToString();
    }

    public static bool AreIn(string library) => Directory.Exists(Path.Combine(library, Rules.Current.Guides.Folder));

    /// <summary>How long the three longest topic guides are, which is the most a request can add.</summary>
    public static long MostTopics(string library) => Rules.Current.Guides.Topics.Select(t => new FileInfo(Path.Combine(library, Rules.Current.Guides.Folder, t.File))).Where(f => f.Exists).Select(f => f.Length).OrderDescending().Take(3).Sum();

    private static string Named(string root, string file) => Path.GetRelativePath(root, file).Replace('\\', '/');
}
