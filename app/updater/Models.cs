using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Json = System.Collections.Generic.Dictionary<string, object>;

namespace AecToolbar.Updater
{
    /// <summary>
    /// The toolbar's model health script leaves its counts on this PC. This passes them on, one file per model and PC,
    /// so two PCs never write the same file. The PC is a random number.
    /// </summary>
    internal static partial class Program
    {
        private static readonly string[] counts = { "at", "revit", "size", "warnings", "cadImports", "inPlace", "unplacedRooms", "looseViews" };

        private static void ShareModels(string office)
        {
            var mine = Path.Combine(home, "model-health");
            if (!Directory.Exists(mine)) return;
            var found = new List<(string File, Json Look)>();
            foreach (var f in Directory.GetFiles(mine, "*.json"))
                try { if (new FileInfo(f).Length < 10_000) found.Add((f, Read(f))); } catch (Exception e) when (e is ArgumentException || e is InvalidOperationException || e is InvalidCastException) { File.Delete(f); }
            found.RemoveAll(x => !Regex.IsMatch(Text(x.Look, "model"), "^[0-9a-f]{24}$") || Text(x.Look, "at").Length < 10);
            if (found.Count == 0) return;
            var state = State();
            if (Text(state, "modelsId") == "") { state["modelsId"] = Guid.NewGuid().ToString("N").Substring(0, 12); SaveState(state); }
            var folder = Path.Combine(office, "status", "models");
            Directory.CreateDirectory(folder);
            foreach (var model in found.GroupBy(x => Text(x.Look, "model")))
            {
                var file = Path.Combine(folder, $"{model.Key}-{Text(state, "modelsId")}.json");
                object[] before = null;
                try { if (File.Exists(file)) before = Read(file)["points"] as object[]; } catch (Exception e) when (e is ArgumentException || e is KeyNotFoundException || e is InvalidOperationException) { }
                var points = (before ?? new object[0]).OfType<Json>().Concat(model.Select(x => counts.ToDictionary(k => k, k => x.Look.TryGetValue(k, out var v) ? v : null)))
                    .GroupBy(p => Text(p, "at").PadRight(10).Substring(0, 10)).Select(d => d.OrderBy(p => Text(p, "at"), StringComparer.Ordinal).Last()).OrderBy(p => Text(p, "at"), StringComparer.Ordinal).ToList();
                var text = json.Serialize(new Json { ["model"] = model.Key, ["name"] = Text(model.OrderBy(x => Text(x.Look, "at"), StringComparer.Ordinal).Last().Look, "name"), ["points"] = points.Skip(Math.Max(0, points.Count - 1500)).ToArray() });
                File.WriteAllText(file + ".new", text, new UTF8Encoding(false));
                if (File.Exists(file)) File.Delete(file);
                File.Move(file + ".new", file);
                foreach (var x in model) File.Delete(x.File);
            }
            log.Add($"Shared the health of {found.Select(x => Text(x.Look, "model")).Distinct().Count()} models with the office.");
        }
    }
}
