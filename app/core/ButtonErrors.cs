using System.Text.Json;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>One fault in one button, added up over the office. It says how many PCs, never which.</summary>
/// <param name="Button">Where the button is in the published toolbar.</param>
/// <param name="Rev">The newest revision it was seen in.</param>
/// <param name="Runs">How often the button ran on the PCs that share errors.</param>
public sealed record ButtonError(string Button, string What, string Text, int Count, int Pcs, string Last, int Rev, string[] Revit, int Runs);
public sealed record ErrorReport(int Pcs, List<ButtonError> Errors);

/// <summary>Reads what office PCs share about failing buttons. The updater writes these files, with names and paths already removed.</summary>
public static class ButtonErrors
{
    private sealed record One(string? Button, string? What, string? Text, int Count, string? Last, int Rev, string[]? Revit);
    private sealed record File_(string? Seen, Dictionary<string, int>? Runs, One[]? Errors);

    /// <summary>A PC that stops reporting drops out, so old faults don't stay for ever.</summary>
    private const int Days = 45;

    public static string FolderIn(string statusFolder) => Path.Combine(statusFolder, "errors");

    public static ErrorReport Read(string statusFolder)
    {
        var folder = FolderIn(statusFolder);
        if (!Directory.Exists(folder)) return new(0, []);
        List<File_> files = [];
        foreach (var f in Directory.GetFiles(folder, "*.json"))
            try
            {
                if (new FileInfo(f).Length < 1_000_000 && JsonSerializer.Deserialize<File_>(File.ReadAllText(f), Office.Json) is { } one
                    && DateTime.TryParse(one.Seen, out var seen) && DateTime.Today - seen < TimeSpan.FromDays(Days)) files.Add(one);
            }
            catch (JsonException) { /* Half written. It will be whole at the next look. */ }
        var runs = files.SelectMany(f => f.Runs ?? []).GroupBy(r => r.Key, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.Sum(r => r.Value), StringComparer.OrdinalIgnoreCase);
        var errors = files.SelectMany((f, pc) => (f.Errors ?? []).Where(e => e.Button is not null && e.What is not null).Select(e => (pc, e)))
            // The same fault often names a different element each time.
            .GroupBy(x => x.e.Button!.ToLowerInvariant() + "\n" + Regex.Replace(x.e.What!, @"\d+", "#"))
            .Select(g =>
            {
                var newest = g.OrderByDescending(x => x.e.Last, StringComparer.Ordinal).ThenByDescending(x => x.e.Rev).First().e;
                return new ButtonError(newest.Button!, newest.What!, newest.Text ?? "", g.Sum(x => x.e.Count), g.Select(x => x.pc).Distinct().Count(), newest.Last ?? "", g.Max(x => x.e.Rev),
                    [.. g.SelectMany(x => x.e.Revit ?? []).Distinct().Order()], runs.GetValueOrDefault(newest.Button!));
            });
        return new(files.Count, [.. errors.OrderByDescending(e => e.Pcs).ThenByDescending(e => e.Count).Take(200)]);
    }

    /// <summary>Removes what was shared. PCs stop sharing at their next sign-in.</summary>
    public static void Clear(string statusFolder)
    {
        var folder = FolderIn(statusFolder);
        if (Directory.Exists(folder)) foreach (var f in Directory.GetFiles(folder, "*.json")) File.Delete(f);
    }
}
