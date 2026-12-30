using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>What the editor shows and sends back. Items keep the id they were opened with; new ones have ids of their own.</summary>
public sealed class ToolbarModel
{
    public List<TabModel> Tabs { get; set; } = [];
    public List<PanelModel> Panels { get; set; } = [];
    /// <summary>Changes when a file outside the buttons changes, such as a shared library.</summary>
    public string Shared { get; set; } = "";
    /// <summary>Messages staff see when they start certain Revit commands.</summary>
    public List<OfficeRule> Rules { get; set; } = [];
    /// <summary>Commands that already run a script somebody wrote by hand.</summary>
    public List<string> OwnRules { get; set; } = [];
    /// <summary>Models are counted after a sync or save.</summary>
    public bool Health { get; set; }
    /// <summary>Somebody's own script is where model health would go.</summary>
    public bool OwnHealth { get; set; }
}
public sealed class TabModel
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
}
public sealed class PanelModel
{
    public string Id { get; set; } = "";
    public string Tab { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>In the folder but missing from the tab's layout list.</summary>
    public bool Off { get; set; }
    public List<ItemModel> Items { get; set; } = [];
    public List<ItemModel> Hidden { get; set; } = [];
}
public sealed class ItemModel
{
    public string Id { get; set; } = "";
    /// <summary>python, csharp, dynamo, link, file, other, stack, pulldown or separator.</summary>
    public string Kind { get; set; } = "";
    public string Name { get; set; } = "";
    public string Tip { get; set; } = "";
    /// <summary>The picture itself as a data address, or empty.</summary>
    public string Icon { get; set; } = "";
    public string? IconDark { get; set; }
    /// <summary>The script's file name, or the address a link opens.</summary>
    public string Target { get; set; } = "";
    /// <summary>A file, or a draft folder, to bring in when saving.</summary>
    public string? Source { get; set; }
    public string FileVersion { get; set; } = "";
    /// <summary>The script is still the placeholder this app writes for a new button.</summary>
    public bool Starter { get; set; }
    public string? Suffix { get; set; }
    /// <summary>The layout line behind a separator: a line, a slide-out, or an entry pyRevit ignores.</summary>
    public string? Entry { get; set; }
    public List<ItemModel> Items { get; set; } = [];
    public List<ItemModel> Hidden { get; set; } = [];

    public bool IsGroup => Kind is "stack" or "pulldown";
}

public static partial class Reader
{
    [GeneratedRegex("""^__(title|doc)__\s*=\s*[uUrR]*("{3}|'{3})(.*?)\2""", RegexOptions.Multiline | RegexOptions.Singleline)]
    private static partial Regex LongText();
    [GeneratedRegex("""^__(title|doc)__\s*=\s*[uUrR]*(["'])((?:\\.|(?!\2)[^\\\r\n])*)\2""", RegexOptions.Multiline)]
    private static partial Regex ShortText();

    /// <summary>The language pyRevit is set to on this PC.</summary>
    public static string Locale { get; set; } = Rules.Current.DefaultLocale;

    /// <param name="content">False skips reading scripts, when only what is on screen matters.</param>
    public static ToolbarModel Read(Toolbar t, bool content = true)
    {
        var model = new ToolbarModel { Rules = OfficeRules.All(t.Folder), OwnRules = OfficeRules.Taken(t.Folder), Health = ModelHealth.IsOn(t.Folder), OwnHealth = ModelHealth.Taken(t.Folder) };
        List<(Item Item, ItemModel Model)> buttons = [];
        List<ItemModel> Shown(Item group) =>
            [.. group.Slots.Select((s, i) => s.Item is { } item ? One(item, s.Entry) : new ItemModel { Id = $"{group.Id}#{i}", Kind = "separator", Entry = s.Entry })];
        List<ItemModel> Unshown(Item group) => [.. group.Children.Where(c => c.Hidden).Select(c => One(c, null))];
        ItemModel One(Item item, string? entry)
        {
            var m = Read(item, entry);
            if (item.IsContainer) { m.Items = Shown(item); m.Hidden = Unshown(item); }
            else buttons.Add((item, m));
            return m;
        }
        foreach (var tab in t.Root.Children)
        {
            model.Tabs.Add(new() { Id = tab.Id, Name = TitleOf(tab, null) });
            foreach (var p in tab.Slots.Where(s => s.Item is not null).Select(s => s.Item!).Concat(tab.Children.Where(c => c.Hidden)))
                model.Panels.Add(new() { Id = p.Id, Tab = tab.Id, Name = TitleOf(p, null), Off = p.Hidden, Items = Shown(p), Hidden = Unshown(p) });
        }
        if (!content) return model;
        Parallel.ForEach(buttons, new ParallelOptions { MaxDegreeOfParallelism = 8 }, b => b.Model.FileVersion = Content(b.Item));
        model.Shared = Shared(t);
        return model;
    }

    public static string Clean(string s) => s.Replace("\r\n", "\n").Trim();

    /// <summary>pyRevit's order: the layout's [title:…], bundle.yaml, the script, then the folder name.</summary>
    public static string TitleOf(Item item, string? entry)
    {
        if (entry is not null && entry.StartsWith(item.Name) && Regex.Match(entry, @"\[title:(.*)\]$", RegexOptions.Singleline) is { Success: true } m)
            return Clean(m.Groups[1].Value.Replace("\\n", "\n"));
        return item.Bundle.Text(Rules.Current.Keys["title"], Locale) is { Length: > 0 } title ? Clean(title) : FromScript(item, "title") ?? item.Name;
    }

    private static string? FromScript(Item item, string what)
    {
        if (ScriptOf(item.Folder) is not { } script || !script.EndsWith(".py", StringComparison.OrdinalIgnoreCase)) return null;
        var text = File.ReadAllText(script);
        var m = LongText().Matches(text).Concat(ShortText().Matches(text)).FirstOrDefault(m => m.Groups[1].Value == what && m.Groups[3].Value != "");
        return m is null ? null : Clean(m.Groups[3].Value.Replace("\\n", "\n").Replace("\\'", "'").Replace("\\\"", "\""));
    }

    /// <summary>The file pyRevit runs: script.*, then *_script.*, then any script that is not a config file.</summary>
    public static string? ScriptOf(string folder)
    {
        var files = Directory.GetFiles(folder);
        bool Is(string f, Func<string, string, bool> test) => Rules.Current.Scripts.Keys.Any(e => f.EndsWith(e, StringComparison.OrdinalIgnoreCase) && test(Path.GetFileNameWithoutExtension(f).ToLowerInvariant(), e));
        var name = Rules.Current.ScriptName;
        return files.FirstOrDefault(f => Is(f, (n, _) => n == name)) ?? files.FirstOrDefault(f => Is(f, (n, _) => n.EndsWith("_" + name)))
            ?? files.FirstOrDefault(f => Is(f, (n, _) => n != "config" && !n.EndsWith("_config")));
    }

    private static string? IconOf(string folder, bool dark)
    {
        var rules = Rules.Current;
        var exact = Path.Combine(folder, dark ? rules.IconDark : rules.Icon);
        if (File.Exists(exact)) return exact;
        return Directory.GetFiles(folder).FirstOrDefault(f =>
        {
            var n = Path.GetFileName(f).ToLowerInvariant();
            return (n.EndsWith(".png") || n.EndsWith(".ico")) && (n.Contains("icon") || n.StartsWith("on.")) && n.Contains("dark") == dark;
        });
    }
    private static string? Picture(string? file) =>
        file is null ? null : $"data:image/{(file.EndsWith(".ico", StringComparison.OrdinalIgnoreCase) ? "x-icon" : "png")};base64,{Convert.ToBase64String(File.ReadAllBytes(file))}";

    private static ItemModel Read(Item item, string? entry)
    {
        var rules = Rules.Current;
        var m = new ItemModel { Id = item.Id, Name = TitleOf(item, entry), Suffix = item.Suffix, Icon = Picture(IconOf(item.Folder, false)) ?? "", IconDark = Picture(IconOf(item.Folder, true)) };
        m.Tip = item.Bundle.Text(rules.Keys["tooltip"], Locale) is { Length: > 0 } tip ? Clean(tip) : FromScript(item, "doc") ?? "";
        if (item.IsContainer)
        {
            m.Kind = rules.IsStack(item.Suffix) ? "stack" : "pulldown";
            return m;
        }
        if (item.Suffix == rules.Suffixes["link"])
        {
            m.Target = item.Bundle.Text(rules.Keys["link"], Locale) ?? "";
            m.Kind = Regex.IsMatch(m.Target, @"^([a-z]:|\\\\|file:)", RegexOptions.IgnoreCase) ? "file" : "link";
            return m;
        }
        var script = ScriptOf(item.Folder);
        m.Target = script is null ? "" : Path.GetFileName(script);
        m.Starter = script is not null && Starters.Is(script);
        m.Kind = script is not null ? rules.Scripts[Path.GetExtension(script).ToLowerInvariant()] : item.Suffix == rules.Suffixes["python"] ? "python" : "other";
        return m;
    }

    private static readonly string[] shownElsewhere = [.. new[] { "title", "tooltip", "link", "badge" }.SelectMany(k => Rules.Current.Keys[k])];

    private static string Short(StringBuilder text) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text.ToString())))[..16];

    /// <summary>Everything a button runs or depends on, apart from its icon and the text shown in the editor.</summary>
    private static string Content(Item item)
    {
        var text = new StringBuilder(item.Bundle.Settings(shownElsewhere));
        foreach (var (name, file) in Folders.List(item.Folder).Files)
            if (!name.Equals(Rules.Current.BundleFile, StringComparison.OrdinalIgnoreCase) && file != IconOf(item.Folder, false) && file != IconOf(item.Folder, true))
                text.Append('\n').Append(name).Append('|').Append(Folders.Hash(file));
        return Short(text);
    }

    private static string Shared(Toolbar t)
    {
        var buttons = t.All().Where(i => !i.IsContainer).Select(i => i.Id + "/").ToHashSet(StringComparer.OrdinalIgnoreCase);
        var groups = t.All().Where(i => i.IsContainer).Append(t.Root).ToList();
        var own = groups.SelectMany(g => new[] { g.Bundle.Path, IconOf(g.Folder, false), IconOf(g.Folder, true) }).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var text = new StringBuilder();
        foreach (var g in groups.Where(g => g.Bundle.Exists).OrderBy(g => g.Id, StringComparer.Ordinal))
            if (g.Bundle.Settings(shownElsewhere) is { Length: > 0 } s) text.Append(g.Name).Append(s).Append('\n');
        foreach (var (name, file) in Folders.List(t.Folder).Files)
            if (!own.Contains(file) && !Within(name) && !OfficeRules.IsOurs(name, File.ReadAllBytes(file))) text.Append(name).Append('|').Append(Folders.Hash(file)).Append('\n');
        return Short(text);

        bool Within(string name)
        {
            for (var i = name.IndexOf('/'); i >= 0; i = name.IndexOf('/', i + 1)) if (buttons.Contains(name[..(i + 1)])) return true;
            return false;
        }
    }
}

/// <summary>Placeholder scripts for new buttons.</summary>
public static class Starters
{
    private const string Python = "# -*- coding: utf-8 -*-\r\nfrom pyrevit import forms\r\n\r\nforms.alert(\"This button has no script yet.\")\r\n";
    private const string CSharp = "using Autodesk.Revit.Attributes;\r\nusing Autodesk.Revit.DB;\r\nusing Autodesk.Revit.UI;\r\n\r\n[Transaction(TransactionMode.Manual)]\r\npublic class Command : IExternalCommand\r\n{\r\n    public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)\r\n    {\r\n        TaskDialog.Show(\"New button\", \"This button has no script yet.\");\r\n        return Result.Succeeded;\r\n    }\r\n}\r\n";

    public static string? For(string kind) => kind switch { "python" => Python, "csharp" => CSharp, _ => null };
    public static bool Is(string file) => new FileInfo(file).Length < 2000 && (File.ReadAllText(file) is Python or CSharp);
}
