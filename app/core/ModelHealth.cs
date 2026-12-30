using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>One look at a model. A count is null when Revit could not give it, such as the file size of a cloud model.</summary>
public sealed record HealthPoint(string At, string Revit, long? Size, int? Warnings, int? CadImports, int? InPlace, int? UnplacedRooms, int? LooseViews);
public sealed record ModelHistory(string Id, string Name, List<HealthPoint> Points);

/// <summary>
/// Counts a few things in each model after it is synced or saved. A small script in the toolbar does the counting inside Revit
/// and saves the numbers on that PC. The updater passes them to the office folder, so a slow network can never hold Revit up.
/// </summary>
public static class ModelHealth
{
    // As with office rules, a script counts as ours only while it is exactly this text. If it must change, recognise the old text too.
    private const string Script = """"
        # -*- coding: utf-8 -*-
        # Model health, made by AEC Toolbar. Turn it on or off in the app, under Models.
        # If you edit this file yourself, the app leaves it alone from then on.
        """Counts warnings and a few other things in this model, once a day. It never changes the model."""
        import hashlib
        import json
        import os
        import time


        def number(count):
            try:
                return int(count())
            except Exception:
                return None


        def look(doc):
            from Autodesk.Revit.DB import BuiltInCategory, Family, FilteredElementCollector, ImportInstance, ModelPathUtils, View, Viewport, ViewType

            # A shared model is counted after a sync, not at every local save.
            if doc is None or doc.IsFamilyDocument or doc.IsLinked or (doc.IsWorkshared and not SYNCED):
                return
            cloud = doc.IsModelInCloud
            if cloud:
                path = doc.GetCloudModelPath().GetModelGUID().ToString()
                name = doc.Title
            elif doc.IsWorkshared:
                path = ModelPathUtils.ConvertModelPathToUserVisiblePath(doc.GetWorksharingCentralModelPath())
                name = path.replace("/", "\\").split("\\")[-1]
            else:
                path = doc.PathName
                name = path.split("\\")[-1]
            if not path:
                return
            if name.lower().endswith(".rvt"):
                name = name[:-4]
            who = "_" + doc.Application.Username
            if name.lower().endswith(who.lower()):
                name = name[:-len(who)]

            folder = os.path.join(os.environ["LOCALAPPDATA"], "AEC Toolbar", "model-health")
            if not os.path.isdir(folder):
                os.makedirs(folder)
            model = hashlib.sha256(path.lower().encode("utf-8")).hexdigest()[:24]
            mark = os.path.join(folder, model + ".last")
            if os.path.isfile(mark):
                with open(mark) as f:
                    day, slow = f.read().split()
                # A model that takes long to count is counted once a week.
                if time.time() - os.path.getmtime(mark) < (6.5 * 86400 if slow == "slow" else 0) or day == time.strftime("%Y-%m-%d"):
                    return

            def every(kind):
                return FilteredElementCollector(doc).OfClass(kind)

            def loose_views():
                kinds = (ViewType.FloorPlan, ViewType.CeilingPlan, ViewType.EngineeringPlan, ViewType.AreaPlan, ViewType.Section, ViewType.Elevation, ViewType.Detail, ViewType.DraftingView, ViewType.ThreeD)
                placed = set(p.ViewId.ToString() for p in every(Viewport))
                return sum(1 for v in every(View) if not v.IsTemplate and v.ViewType in kinds and v.Id.ToString() not in placed)

            start = time.time()
            found = {
                "model": model,
                "name": name,
                "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "revit": doc.Application.VersionNumber,
                "size": None if cloud else number(lambda: os.path.getsize(path)),
                "warnings": number(lambda: doc.GetWarnings().Count),
                "cadImports": number(lambda: sum(1 for i in every(ImportInstance) if not i.IsLinked)),
                "inPlace": number(lambda: sum(1 for f in every(Family) if f.IsInPlace)),
                "unplacedRooms": number(lambda: sum(1 for r in FilteredElementCollector(doc).OfCategory(BuiltInCategory.OST_Rooms).WhereElementIsNotElementType() if r.Location is None)),
                "looseViews": number(loose_views),
            }
            text = json.dumps(found)
            done = os.path.join(folder, "%s-%s.json" % (model, time.strftime("%Y%m%d%H%M%S")))
            with open(done + ".new", "w") as f:
                f.write(text)
            os.rename(done + ".new", done)
            with open(mark, "w") as f:
                f.write("%s %s" % (time.strftime("%Y-%m-%d"), "slow" if time.time() - start > 5 else "quick"))


        from pyrevit import EXEC_PARAMS

        SYNCED = {{SYNCED}}
        try:
            look(EXEC_PARAMS.event_args.Document)
        except Exception:
            # Counting must never get in the way of anybody's work.
            pass

        """";

    private static readonly Rules.HealthRules rules = Rules.Current.ModelHealth;
    private static IEnumerable<(string Path, string Text)> Files() =>
        new[] { (rules.Synced, "True"), (rules.Saved, "False") }.Select(f => ($"{rules.Folder}/{f.Item1}", Script.Replace("\r\n", "\n").Replace("{{SYNCED}}", f.Item2)));
    private static string At(string toolbar, string path) => Path.Combine(toolbar, path.Replace('/', Path.DirectorySeparatorChar));

    public static bool IsOurs(string path, byte[] bytes) => bytes.Length < 60_000 && Files().Any(f => f.Path.Equals(path, StringComparison.OrdinalIgnoreCase) && f.Text == Encoding.UTF8.GetString(bytes).Replace("\r\n", "\n"));
    private static bool Ours(string toolbar, string path) => File.Exists(At(toolbar, path)) && IsOurs(path, File.ReadAllBytes(At(toolbar, path)));

    public static bool IsOn(string toolbar) => Files().All(f => Ours(toolbar, f.Path));
    /// <summary>The toolbar has somebody's own script where ours would go.</summary>
    public static bool Taken(string toolbar) => Files().Any(f => File.Exists(At(toolbar, f.Path)) && !Ours(toolbar, f.Path));

    public static void Put(string toolbar, bool on)
    {
        if (on == IsOn(toolbar)) return;
        if (on && Taken(toolbar)) throw new RefusedException("This toolbar already has its own script that runs when a model is saved or synced, so model health can't be turned on.");
        foreach (var (path, text) in Files())
        {
            var file = At(toolbar, path);
            if (on) { Directory.CreateDirectory(Path.GetDirectoryName(file)!); File.WriteAllText(file, text); }
            else if (Ours(toolbar, path)) File.Delete(file);
        }
        var folder = Path.Combine(toolbar, rules.Folder);
        if (!on && Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder);
    }

    private sealed record File_(string? Model, string? Name, HealthPoint[]? Points);
    public static string FolderIn(string statusFolder) => Path.Combine(statusFolder, "models");

    /// <summary>Joins what each PC saw of a model into one history, with the last look of each day.</summary>
    public static List<ModelHistory> Read(string statusFolder)
    {
        var folder = FolderIn(statusFolder);
        if (!Directory.Exists(folder)) return [];
        List<File_> files = [];
        foreach (var f in Directory.GetFiles(folder, "*.json"))
            try { if (new FileInfo(f).Length < 1_000_000 && JsonSerializer.Deserialize<File_>(File.ReadAllText(f), Office.Json) is { Model: not null, Name: not null, Points.Length: > 0 } one) files.Add(one with { Points = [.. one.Points.Where(p => DateTime.TryParse(p?.At, out _))] }); }
            catch (JsonException) { /* Half written. It will be whole at the next look. */ }
        return [.. files.GroupBy(f => f.Model!).Select(g => new ModelHistory(g.Key, g.OrderByDescending(f => f.Points!.Max(p => p.At), StringComparer.Ordinal).First().Name!,
            [.. g.SelectMany(f => f.Points!).GroupBy(p => p.At[..10]).Select(d => d.MaxBy(p => p.At, StringComparer.Ordinal)!).OrderBy(p => p.At, StringComparer.Ordinal)]))
            .Where(m => m.Points.Count > 0).OrderBy(m => m.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    /// <summary>Forgets some models. One that is still in use comes back at its next count, without its past.</summary>
    public static void Remove(string statusFolder, IReadOnlyCollection<string> models)
    {
        var folder = FolderIn(statusFolder);
        if (!Directory.Exists(folder)) return;
        foreach (var f in Directory.GetFiles(folder, "*.json"))
            try { if (JsonSerializer.Deserialize<File_>(File.ReadAllText(f), Office.Json)?.Model is { } m && models.Contains(m)) File.Delete(f); }
            catch (JsonException) { /* Half written, so nobody has seen it in the list yet. */ }
    }

    public static void Clear(string statusFolder)
    {
        var folder = FolderIn(statusFolder);
        if (Directory.Exists(folder)) foreach (var f in Directory.GetFiles(folder, "*.json")) File.Delete(f);
    }
}
