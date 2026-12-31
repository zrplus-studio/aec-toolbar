using System.Text.Json;
using AecToolbar.Core;

namespace AecToolbar.Desktop;

public sealed record Recent(string Path, string Name, string Office);
public sealed record LogEntry(DateTime When, string Text, bool Bad);

/// <summary>What the app remembers on this PC. None of it leaves the PC.</summary>
public sealed record Preferences
{
    public string Theme { get; init; } = "system";
    /// <summary>normal, large or larger, as in AEC Folio. Each person has their own.</summary>
    public string TextSize { get; init; } = "normal";
    public bool Ai { get; init; } = true;
    /// <summary>Which AI tool to open. Empty means the first one found.</summary>
    public string Assistant { get; init; } = "";
    public bool HideSuggestion { get; init; }
    public bool Badges { get; init; } = true;
    public bool MoreTools { get; init; } = true;
    /// <summary>The program that opens scripts. Empty means Notepad.</summary>
    public string Editor { get; init; } = "";
    /// <summary>Null until the window has been closed once.</summary>
    public WindowPlace? Window { get; init; }
    public List<Recent> Recent { get; init; } = [];
    /// <summary>For each AI tool, the references switched on or off by hand. See References.cs.</summary>
    public Dictionary<string, Dictionary<string, bool>> References { get; init; } = [];
    public List<OwnLink> ReferenceLinks { get; init; } = [];
    /// <summary>Keys are not kept here. See Services.cs.</summary>
    public Dictionary<string, ServiceChoice> Services { get; init; } = [];
}

/// <summary>Which changes this person has read, and how scripts did when tested. Each mark belongs to one exact version of a file.</summary>
public sealed record Marks(Dictionary<string, DateTime> Read, Dictionary<string, TestResult> Tests)
{
    private static string At => Path.Combine(Settings.Home, "review.json");
    private static readonly Lock gate = new();

    public static Marks Load()
    {
        lock (gate)
            try { return File.Exists(At) ? JsonSerializer.Deserialize<Marks>(File.ReadAllText(At), Office.Json) ?? new([], []) : new([], []); }
            catch (JsonException) { return new([], []); }
    }
    public static void Change(Action<Marks> change)
    {
        lock (gate)
        {
            var m = Load();
            change(m);
            foreach (var old in m.Read.OrderByDescending(r => r.Value).Skip(5000).Select(r => r.Key).ToList()) m.Read.Remove(old);
            foreach (var old in m.Tests.OrderByDescending(r => r.Value.When).Skip(500).Select(r => r.Key).ToList()) m.Tests.Remove(old);
            Directory.CreateDirectory(Settings.Home);
            File.WriteAllText(At + ".new", JsonSerializer.Serialize(m, Office.Json));
            File.Move(At + ".new", At, true);
        }
    }
}

public static class Settings
{
    public static string Home { get; } = Environment.GetEnvironmentVariable("AEC_TOOLBAR_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AEC Toolbar");
    public static string Backups => Path.Combine(Home, "backups");
    private static string PreferenceFile => Path.Combine(Home, "settings.json");
    private static string LogFile => Path.Combine(Home, "log.jsonl");
    private static readonly Lock gate = new();

    public static Preferences Load()
    {
        lock (gate)
            try { return File.Exists(PreferenceFile) ? JsonSerializer.Deserialize<Preferences>(File.ReadAllText(PreferenceFile), Office.Json) ?? new() : new(); }
            catch (JsonException) { return new(); }
    }

    /// <summary>How much bigger the whole window is drawn.</summary>
    public static double Scale(Preferences p) => p.TextSize switch { "large" => 1.125, "larger" => 1.25, _ => 1 };

    public static Preferences Change(Func<Preferences, Preferences> change)
    {
        lock (gate)
        {
            var next = change(Load());
            Directory.CreateDirectory(Home);
            File.WriteAllText(PreferenceFile + ".new", JsonSerializer.Serialize(next, Office.Json));
            File.Move(PreferenceFile + ".new", PreferenceFile, true);
            return next;
        }
    }

    private static readonly JsonSerializerOptions line = new(Office.Json) { WriteIndented = false };
    public static void Note(string text, bool bad = false)
    {
        lock (gate)
        {
            Directory.CreateDirectory(Home);
            var kept = File.Exists(LogFile) ? File.ReadAllLines(LogFile).TakeLast(499) : [];
            File.WriteAllLines(LogFile, kept.Append(JsonSerializer.Serialize(new LogEntry(DateTime.UtcNow, text, bad), line)).ToList());
        }
    }

    public static void ClearLog() { lock (gate) File.Delete(LogFile); }

    public static List<LogEntry> Log()
    {
        lock (gate)
        {
            List<LogEntry> all = [];
            foreach (var l in File.Exists(LogFile) ? File.ReadAllLines(LogFile) : [])
                try { all.Add(JsonSerializer.Deserialize<LogEntry>(l, line)!); } catch (JsonException) { }
            all.Reverse();
            return all;
        }
    }
}
