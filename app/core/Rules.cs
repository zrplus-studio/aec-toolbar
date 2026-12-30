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
    string Guides,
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
public sealed class RefusedException(string message) : Exception(message);
