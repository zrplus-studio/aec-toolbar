using AecToolbar.Core;

namespace AecToolbar.Desktop;

/// <param name="Id">The page explains each place by this name, in ui/src/places.ts.</param>
public sealed record Place(string Id, string Path, long Bytes, int Files);

/// <summary>Everything the app and its updater keep on this PC and in the office folder. A new place to store something must be added here.</summary>
internal static class Stored
{
    private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    /// <summary>Where the updater works. The same folder as the app's own, unless a test moved one of them.</summary>
    private static string Updates => Environment.GetEnvironmentVariable("AEC_TOOLBAR_HOME") ?? Path.Combine(Local, "AEC Toolbar");
    private static string Downloads => Path.Combine(Settings.Home, "downloads");

    public static List<Place> List(string? office)
    {
        string Home(string name) => Path.Combine(Settings.Home, name);
        List<(string Id, string Path)> places =
        [
            ("app", Path.TrimEndingDirectorySeparator(AppContext.BaseDirectory)), ("settings", Home("settings.json")), ("log", Home("log.jsonl")), ("review", Home("review.json")), ("aiKeys", Home("ai-keys.json")),
            ("backups", Settings.Backups), ("drafts", Home("drafts")), ("downloads", Downloads), ("browser", Home("browser")), ("launcher", Home("launcher")),
            ("installed", Path.Combine(Updates, "toolbars")), ("updaterLog", Path.Combine(Updates, "updater.log")), ("modelCounts", Path.Combine(Updates, "model-health")), ("errorNotes", Path.Combine(Updates, "button-errors")),
            ("updater", Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "AEC Toolbar Updater")), ("updaterMine", Path.Combine(Local, "AEC Toolbar Updater")),
        ];
        if (Launcher.IsOn || Settings.Load().Recent.Any(r => Api.InRevit(r.Path))) places.Add(("pyrevit", Api.ConfigFile));
        if (office is not null && Directory.Exists(office))
            places.AddRange([("releases", Path.Combine(office, "releases")), ("pcs", Path.Combine(office, "status")), ("models", ModelHealth.FolderIn(Path.Combine(office, "status"))), ("errors", ButtonErrors.FolderIn(Path.Combine(office, "status"))), ("installer", Path.Combine(office, "pyrevit")), ("editing", Editing.FolderIn(office))]);
        return [.. places.Select(Look).OfType<Place>()];
    }

    private static Place? Look((string Id, string Path) p)
    {
        try
        {
            if (File.Exists(p.Path)) return new(p.Id, p.Path, new FileInfo(p.Path).Length, 1);
            if (!Directory.Exists(p.Path)) return null;
            // The PC list has its own files in a folder that also holds the models and errors.
            var files = new DirectoryInfo(p.Path).EnumerateFiles("*", new EnumerationOptions { RecurseSubdirectories = p.Id != "pcs", IgnoreInaccessible = true }).Select(f => f.Length).ToList();
            return files.Count == 0 ? null : new(p.Id, p.Path, files.Sum(), files.Count);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return new(p.Id, p.Path, 0, 0); }
    }

    /// <summary>Only things the app can do without. Settings and the newest backups are never cleared here.</summary>
    public static void Clear(string id)
    {
        switch (id)
        {
            case "backups": Settings.Note($"Deleted {Backups.KeepNewest(Settings.Backups)} older backups."); break;
            case "drafts": Assistants.Clear(); Settings.Note("Deleted the AI drafts."); break;
            case "downloads": Saver.TryDelete(Downloads); Settings.Note("Deleted downloaded pyRevit installers."); break;
            case "log": Settings.ClearLog(); break;
            default: throw new RefusedException("This can't be cleared from here.");
        }
    }
}
