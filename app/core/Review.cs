using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>Something in a script worth a second look. Lines count from 1.</summary>
/// <param name="New">At least one of the lines was not in the published version.</param>
public sealed record Risk(string Text, int[] Lines, bool New);

/// <summary>A file that differs from the published version and can run, or be used by something that runs.</summary>
/// <param name="Item">The button it belongs to, or empty when several share it.</param>
/// <param name="Change">added, changed or removed.</param>
/// <param name="Before">Null when it is new, or can't be shown as text.</param>
/// <param name="Key">Stands for this exact change. It differs as soon as either version does.</param>
/// <param name="Hash">Stands for the file as it is now. Empty when it was removed.</param>
public sealed record ChangedFile(string Path, string Item, string Change, string? Before, string? After, bool Text, string Key, string Hash, List<Risk> Risks);

/// <summary>Finds what a person should read before a new version goes out.</summary>
public static class Review
{
    private const int TooLong = 400_000;

    private static bool Counts(string path)
    {
        var name = path.Split('/')[^1].ToLowerInvariant();
        return !Rules.Current.NotReviewed.Any(e => name.EndsWith(e, StringComparison.Ordinal)) && !path.Contains("__pycache__/", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>The published files to compare with, read from a version's zip.</summary>
    public static Dictionary<string, byte[]> FromZip(string zip)
    {
        Dictionary<string, byte[]> all = new(StringComparer.OrdinalIgnoreCase);
        using var z = ZipFile.OpenRead(zip);
        foreach (var e in z.Entries.Where(e => e.Name != ""))
        {
            var path = e.FullName.Replace('\\', '/');
            if (!Counts(path)) continue;
            using var s = e.Open();
            using var m = new MemoryStream();
            s.CopyTo(m);
            if (!OfficeRules.IsOurs(path, m.ToArray())) all[path] = m.ToArray();
        }
        return all;
    }

    public static List<ChangedFile> Changes(Dictionary<string, byte[]> before, string toolbar)
    {
        var now = Folders.List(toolbar).Files.Where(f => Counts(f.Key)).ToDictionary(f => f.Key, f => File.ReadAllBytes(f.Value), StringComparer.OrdinalIgnoreCase);
        // Office rules are shown as rules. Their scripts are exactly what this app writes, so there is nothing to read in them.
        foreach (var rule in now.Where(f => OfficeRules.IsOurs(f.Key, f.Value)).Select(f => f.Key).ToList()) now.Remove(rule);
        var gone = before.Keys.Where(k => !now.ContainsKey(k)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        // A moved button keeps its folder name, so its files are compared with where they were.
        var moved = gone.Where(g => ItemOf(g) != "").GroupBy(Short, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() == 1).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        List<ChangedFile> all = [];
        foreach (var (path, bytes) in now.OrderBy(f => f.Key, StringComparer.OrdinalIgnoreCase))
        {
            var was = before.ContainsKey(path) ? path : ItemOf(path) != "" && moved.GetValueOrDefault(Short(path)) is { } from && gone.Remove(from) ? from : null;
            var old = was is null ? null : before[was];
            if (old is not null && old.AsSpan().SequenceEqual(bytes)) continue;
            all.Add(One(path, old is null ? "added" : "changed", old, bytes));
        }
        // Files that went with a whole button are already listed as a removed button.
        foreach (var path in gone.Order(StringComparer.OrdinalIgnoreCase))
            if (ItemOf(path) is var item && (item == "" || Directory.Exists(System.IO.Path.Combine(toolbar, item)))) all.Add(One(path, "removed", before[path], null));
        return all;
    }

    /// <summary>The button folder a file is in, or empty.</summary>
    private static string ItemOf(string path)
    {
        for (var i = path.IndexOf('/'); i >= 0; i = path.IndexOf('/', i + 1))
            if (Rules.Current.Buttons.Contains(System.IO.Path.GetExtension(path[..i]).ToLowerInvariant())) return path[..i];
        return "";
    }
    private static string Short(string path) => ItemOf(path) is { Length: > 0 } item ? item.Split('/')[^1] + path[item.Length..] : path;

    private static ChangedFile One(string path, string change, byte[]? before, byte[]? after)
    {
        static string Sum(byte[]? b) => b is null ? "" : Convert.ToHexStringLower(SHA256.HashData(b));
        var (was, now) = (Read(before), Read(after));
        var text = (before is null || was is not null) && (after is null || now is not null);
        return new(path, ItemOf(path), change, text ? was : null, text ? now : null, text,
            Sum(Encoding.UTF8.GetBytes($"{path}\n{Sum(before)}\n{Sum(after)}")), Sum(after), now is null ? [] : RisksIn(now, was));
    }

    private static string? Read(byte[]? bytes) => bytes is null || bytes.Length > TooLong || Array.IndexOf(bytes, (byte)0) >= 0 ? null : new StreamReader(new MemoryStream(bytes), Encoding.UTF8).ReadToEnd().Replace("\r\n", "\n");

    /// <summary>Points at lines to look at. It can't tell whether they are wrong, and it can miss things.</summary>
    public static List<Risk> RisksIn(string text, string? before = null)
    {
        var known = before?.Split('\n').Select(l => l.Trim()).ToHashSet() ?? [];
        var lines = text.Split('\n');
        List<Risk> all = [];
        foreach (var r in Rules.Current.Risks)
        {
            var found = Enumerable.Range(0, lines.Length).Where(i => lines[i].TrimStart() is var l && !l.StartsWith('#') && !l.StartsWith("//") && Regex.IsMatch(lines[i], r.Find)).ToArray();
            if (found.Length > 0) all.Add(new(r.Text, [.. found.Select(i => i + 1)], found.Any(i => !known.Contains(lines[i].Trim()))));
        }
        return all;
    }

    /// <summary>Whether pyRevit would run this Python script with CPython instead of IronPython.</summary>
    public static bool UsesCPython(string script)
    {
        var bundle = System.IO.Path.Combine(System.IO.Path.GetDirectoryName(script)!, Rules.Current.BundleFile);
        if (File.Exists(bundle) && Regex.Match(File.ReadAllText(bundle), Rules.Current.EngineType, RegexOptions.Multiline) is { Success: true } m) return m.Groups[1].Value == "cpython";
        return Regex.IsMatch(File.ReadLines(script).FirstOrDefault() ?? "", Rules.Current.CPythonFirstLine);
    }
}
