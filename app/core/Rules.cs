using System.Text.Json;

namespace AecToolbar.Core;

/// <summary>What pyRevit allows, read from rules/pyrevit-7.2.json. No other file may hard-code these.</summary>
public sealed record Rules(
    string Pyrevit,
    string Root,
    string BundleFile,
    string[] LayoutKeys,
    Dictionary<string, string[]> Folders,
    string[] Buttons,
    Rules.MarkerText Markers,
    Rules.Range Stack,
    Dictionary<string, string> Suffixes,
    Dictionary<string, string[]> Keys,
    string DefaultLocale,
    string NoProjectNeeded,
    Dictionary<string, string> Scripts,
    string ScriptName,
    string Icon,
    string IconDark,
    string SharedCode,
    string EngineType,
    string CPythonFirstLine,
    Rules.GuideRules Guides,
    string[] NotReviewed,
    Rules.RiskRule[] Risks,
    Rules.CommandRules OfficeRules,
    Rules.HealthRules ModelHealth)
{
    public sealed record MarkerText(string Separator, string Slideout);
    public sealed record Range(int Min, int Max);
    public sealed record HealthRules(string Folder, string Synced, string Saved);
    public sealed record RevitCommand(string Id, string Name, string Group);
    public sealed record CommandRules(string Folder, string File, string Command, RevitCommand[] Commands);
    /// <param name="Topics">Guides to add when the request matches.</param>
    /// <param name="Web">Pages a tool that can go online may look things up on.</param>
    /// <param name="UsualYear">The Revit version to put in web addresses when none is on this PC.</param>
    /// <param name="RevitNames">What pyRevit's own short names for Revit stand for.</param>
    /// <param name="AboutGuides">How a finished button differs from what the guides describe.</param>
    public sealed record GuideRules(string Root, string Folder, string[] LeaveOut, string[] Library, AlwaysGuide[] Always, TopicGuide[] Topics, WebPage[] Web, string UsualYear, Dictionary<string, string> RevitNames, string AboutGuides, string[] Python, string[] Csharp);
    /// <param name="Hint">What else to tell the AI tool about it.</param>
    /// <param name="On">Whether it starts switched on.</param>
    public sealed record WebPage(string Name, string About, string Address, string Hint, bool Python, bool Csharp, bool On);
    public sealed record AlwaysGuide(string File, bool PythonOnly);
    public sealed record TopicGuide(string Find, string File);
    public sealed record RiskRule(string Find, string Text);

    public static Rules Current { get; } = Load();

    private static Rules Load()
    {
        using var stream = typeof(Rules).Assembly.GetManifestResourceStream("rules.json")!;
        return JsonSerializer.Deserialize<Rules>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
    }

    public bool IsContainer(string suffix) => Folders.ContainsKey(suffix);
    public bool IsKnown(string suffix) => IsContainer(suffix) || Buttons.Contains(suffix) || Folders.Values.Any(v => v.Contains(suffix));
    public bool CanHold(string container, string item) => Folders.TryGetValue(container, out var v) && v.Contains(item);
    public bool IsStack(string suffix) => suffix == Suffixes["stack"];
    public bool IsMarker(string text) => text.Contains(Markers.Separator) || text.Contains(Markers.Slideout);
}

/// <summary>The change was refused and nothing was written. The message is for the person using the app.</summary>
public class RefusedException(string message) : Exception(message);

/// <summary>The request was longer than the model can read.</summary>
public sealed class NoRoomException(string message) : RefusedException(message);
