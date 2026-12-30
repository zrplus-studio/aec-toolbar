using System.Text;
using System.Text.RegularExpressions;
using YamlDotNet.Core;
using YamlDotNet.RepresentationModel;

namespace AecToolbar.Core;

/// <summary>
/// One bundle.yaml. It is edited as text, one layout line at a time, so comments, unknown keys, quoting and
/// line endings stay exactly as they were. A YAML reader checks each result before it can be saved.
/// </summary>
public sealed partial class BundleFile
{
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);
    private static readonly byte[] Bom = [0xEF, 0xBB, 0xBF];

    private sealed record Line(string Text, string End);

    private bool bom;
    private bool endsWithoutBreak;
    private string lineBreak = "\r\n";
    private readonly List<Line> lines = [];
    /// <summary>Line numbers of the layout entries. Null when the layout cannot be edited line by line.</summary>
    private List<int>? entryLines;
    private Dictionary<string, YamlNode> otherKeys = [];
    private string? cannotEdit;

    public string Path { get; }
    public bool Exists { get; }
    public byte[] Original { get; }
    public bool HasLayout { get; private set; }
    /// <summary>Layout entries as pyRevit reads them, with any [title:…] part still attached.</summary>
    public List<string> Entries { get; } = [];
    /// <summary>Why pyRevit or this app cannot read the file, or null.</summary>
    public string? Problem { get; private set; }

    [GeneratedRegex(@"^(\s*)-(\s+)(\S.*)$")]
    private static partial Regex EntryPattern();
    [GeneratedRegex(@"^[\p{L}\p{N}_][\p{L}\p{N} _.()&+/-]*$")]
    private static partial Regex PlainPattern();

    public BundleFile(string path)
    {
        Path = path;
        Exists = File.Exists(path);
        Original = Exists ? File.ReadAllBytes(path) : [];
        Load(Original);
    }

    private void Load(byte[] bytes)
    {
        Entries.Clear();
        lines.Clear();
        entryLines = null;
        HasLayout = endsWithoutBreak = false;
        otherKeys = [];
        bom = bytes.AsSpan().StartsWith(Bom);

        string text;
        try { text = Utf8.GetString(bytes, bom ? 3 : 0, bytes.Length - (bom ? 3 : 0)); }
        catch (DecoderFallbackException)
        {
            Problem = cannotEdit = "This file is not saved as UTF-8 text.";
            return;
        }

        foreach (Match m in Regex.Matches(text, @"([^\r\n]*)(\r\n|\n|\r|$)"))
            if (m.Length > 0) lines.Add(new(m.Groups[1].Value, m.Groups[2].Value));
        lineBreak = lines.Where(l => l.End != "").GroupBy(l => l.End).MaxBy(g => g.Count())?.Key ?? "\r\n";
        if (lines.Count > 0 && lines[^1].End == "")
        {
            endsWithoutBreak = true;
            lines[^1] = lines[^1] with { End = lineBreak };
        }

        try
        {
            var (layout, others, count) = Read(text);
            otherKeys = others;
            HasLayout = count > 0;
            if (count > 1) cannotEdit = "This file has more than one layout list.";
            Entries.AddRange(layout);
        }
        catch (YamlException e)
        {
            Problem = cannotEdit = $"Line {e.Start.Line} of this file is not valid YAML.";
            return;
        }
        if (HasLayout && cannotEdit is null) entryLines = FindEntryLines();
        if (HasLayout && entryLines is null) cannotEdit ??= "The layout list is written in a way this app can't edit safely.";
    }

    private static (List<string> Layout, Dictionary<string, YamlNode> Others, int Count) Read(string text)
    {
        var stream = new YamlStream();
        stream.Load(new StringReader(text));
        List<string> layout = [];
        Dictionary<string, YamlNode> others = [];
        var count = 0;
        if (stream.Documents.Count > 1) throw new YamlException("More than one document");
        if (stream.Documents.Count == 0 || stream.Documents[0].RootNode is not YamlMappingNode map) return (layout, others, 0);
        foreach (var (key, value) in map.Children)
        {
            var name = (key as YamlScalarNode)?.Value ?? key.ToString();
            if (!Rules.Current.LayoutKeys.Contains(name.Trim().ToLowerInvariant())) { others[name] = value; continue; }
            count++;
            if (value is YamlSequenceNode list)
                layout.AddRange(list.Children.Select(c => (c as YamlScalarNode)?.Value ?? "").Where(v => !string.IsNullOrWhiteSpace(v)));
        }
        return (layout, others, count);
    }

    private List<int>? FindEntryLines()
    {
        var keys = string.Join('|', Rules.Current.LayoutKeys.Select(Regex.Escape));
        var start = lines.FindIndex(l => Regex.IsMatch(l.Text, $@"^(['""]?)({keys})\1\s*:\s*(#.*)?$", RegexOptions.IgnoreCase));
        if (start < 0) return null;
        List<int> found = [];
        for (var i = start + 1; i < lines.Count; i++)
        {
            var text = lines[i].Text;
            if (string.IsNullOrWhiteSpace(text) || text.TrimStart().StartsWith('#')) continue;
            if (EntryPattern().IsMatch(text)) { found.Add(i); continue; }
            if (!char.IsWhiteSpace(text[0])) break;
            return null;
        }
        return found.Count == Entries.Count ? found : null;
    }

    private void MustBeEditable()
    {
        if (cannotEdit is not null) throw new RefusedException($"{cannotEdit} Nothing was changed: {Path}");
    }

    public bool IsEmpty => lines.Count == 0;

    /// <summary>The name pyRevit matches to a folder: "Name[title:Text]" is "Name".</summary>
    public static string NameOf(string entry)
    {
        var at = entry.IndexOf('[');
        if (at < 0 || !entry.EndsWith(']')) return entry;
        var name = entry[..at].Trim();
        return name == "" ? entry : name;
    }

    /// <summary>Takes an entry out and returns its text as written, with its quotes and end-of-line comment.</summary>
    public string Take(int index)
    {
        MustBeEditable();
        var line = entryLines![index];
        var written = EntryPattern().Match(lines[line].Text).Groups[3].Value;
        lines.RemoveAt(line);
        Entries.RemoveAt(index);
        entryLines.RemoveAt(index);
        for (var i = index; i < entryLines.Count; i++) entryLines[i]--;
        return written;
    }

    public void Insert(int index, string entry, string? written = null)
    {
        MustBeEditable();
        if (!HasLayout) StartLayout();
        var sample = entryLines!.Count > 0 ? EntryPattern().Match(lines[entryLines[Math.Min(index, entryLines.Count - 1)]].Text) : null;
        var prefix = sample is null ? "  - " : $"{sample.Groups[1].Value}-{sample.Groups[2].Value}";
        var line = entryLines.Count == 0 ? KeyLine() + 1 : index < entryLines.Count ? entryLines[index] : entryLines[^1] + 1;
        lines.Insert(line, new(prefix + (written ?? Quote(entry)), lineBreak));
        Entries.Insert(index, entry);
        entryLines.Insert(index, line);
        for (var i = index + 1; i < entryLines.Count; i++) entryLines[i]++;
    }

    /// <summary>Puts the layout in this order. Entries already in the right order keep their exact lines.</summary>
    /// <param name="want">What to look for in the current list, and how to write it if it is not there.</param>
    public void SetLayout(IReadOnlyList<(string Entry, string? Written)> want)
    {
        if (Entries.SequenceEqual(want.Select(w => w.Entry))) return;
        MustBeEditable();
        // Longest run of entries already in order. Those lines stay where they are.
        int n = Entries.Count, m = want.Count;
        var run = new int[n + 1, m + 1];
        for (var i = n - 1; i >= 0; i--)
            for (var j = m - 1; j >= 0; j--)
                run[i, j] = Entries[i] == want[j].Entry ? run[i + 1, j + 1] + 1 : Math.Max(run[i + 1, j], run[i, j + 1]);
        HashSet<int> keep = [];
        for (int i = 0, j = 0; i < n && j < m;)
            if (Entries[i] == want[j].Entry) { keep.Add(i); i++; j++; }
            else if (run[i + 1, j] >= run[i, j + 1]) i++;
            else j++;

        Dictionary<string, string> taken = [];
        for (var i = n - 1; i >= 0; i--)
            if (!keep.Contains(i)) { var entry = Entries[i]; taken[entry] = Take(i); }
        for (var j = 0; j < m; j++)
            if (j >= Entries.Count || Entries[j] != want[j].Entry)
                Insert(j, want[j].Entry, want[j].Written ?? taken.GetValueOrDefault(want[j].Entry));
    }

    /// <summary>An entry as written in the file, with its quotes and end-of-line comment.</summary>
    public string? Written(int index) => entryLines is null ? null : EntryPattern().Match(lines[entryLines[index]].Text).Groups[3].Value;

    private (string Key, YamlNode Value)? Find(string[] keys)
    {
        foreach (var (k, v) in otherKeys)
            if (keys.Contains(k.Trim().ToLowerInvariant())) return (k, v);
        return null;
    }

    private static YamlNode? Localised(YamlMappingNode map, string locale)
    {
        foreach (var want in new[] { locale, Rules.Current.DefaultLocale })
            foreach (var (k, _) in map.Children)
                if (((YamlScalarNode)k).Value?.Replace('-', '_').Equals(want, StringComparison.OrdinalIgnoreCase) == true) return k;
        return map.Children.Count > 0 ? map.Children[0].Key : null;
    }

    /// <summary>A setting's text, in the given language when it has several. Null when it is not set.</summary>
    public string? Text(string[] keys, string locale)
    {
        var value = Find(keys)?.Value;
        if (value is YamlMappingNode map && Localised(map, locale) is { } k) value = map.Children[k];
        return (value as YamlScalarNode)?.Value;
    }

    /// <summary>Every setting except the given ones, as text, to notice when any of them changes.</summary>
    public string Settings(IEnumerable<string> except) =>
        string.Join('\n', otherKeys.Where(o => !except.Contains(o.Key.ToLowerInvariant())).OrderBy(o => o.Key, StringComparer.Ordinal).Select(o => $"{o.Key}={o.Value}"));

    /// <summary>Changes one setting in place, or adds it at the end. Nothing else in the file moves.</summary>
    public void SetText(string[] keys, string text, string locale)
    {
        Load(ToBytes());
        MustBeEditable();
        var quoted = '"' + text.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r\n", "\n").Replace("\n", "\\n").Replace("\t", "\\t") + '"';
        var all = new StringBuilder();
        List<int> starts = [];
        foreach (var l in lines) { starts.Add(all.Length); all.Append(l.Text).Append(l.End); }
        starts.Add(all.Length);

        var found = Find(keys);
        YamlNode? language = null;
        if (found is null) all.Append(keys[0]).Append(": ").Append(quoted).Append(lineBreak);
        else
        {
            var node = found.Value.Value;
            if (node is YamlMappingNode map && (language = Localised(map, locale)) is not null) node = map.Children[language];
            if (node is not YamlScalarNode) throw new RefusedException($"\"{found.Value.Key}\" is written in a way this app can't edit safely. Nothing was changed: {Path}");
            int At(Mark m) => starts[(int)Math.Min(m.Line - 1, lines.Count)] + (int)m.Column - 1;
            int from = At(node.Start), to = Math.Max(from, At(node.End));
            var old = all.ToString(from, to - from);
            all.Remove(from, to - from).Insert(from, (from == to ? " " : "") + quoted + (old.EndsWith('\n') ? lineBreak : ""));
        }
        if (endsWithoutBreak && all.Length >= lineBreak.Length) all.Length -= lineBreak.Length;

        var result = all.ToString();
        try
        {
            var (layout, others, _) = Read(result);
            var name = found?.Key ?? keys[0];
            var same = layout.SequenceEqual(Entries) && others.Count == otherKeys.Count + (found is null ? 1 : 0)
                && others.All(o => o.Key == name ? IsNow(o.Value) : otherKeys.TryGetValue(o.Key, out var was) && was.Equals(o.Value));
            bool IsNow(YamlNode now)
            {
                if (language is null) return (now as YamlScalarNode)?.Value == text.Replace("\r\n", "\n");
                var before = (YamlMappingNode)found!.Value.Value;
                return now is YamlMappingNode after && after.Children.Count == before.Children.Count
                    && after.Children.All(c => c.Key.Equals(language) ? ((c.Value as YamlScalarNode)?.Value == text.Replace("\r\n", "\n")) : before.Children.TryGetValue(c.Key, out var was) && was.Equals(c.Value));
            }
            if (same) { Load(bom ? [.. Bom, .. Utf8.GetBytes(result)] : Utf8.GetBytes(result)); return; }
        }
        catch (YamlException) { }
        throw new RefusedException($"The new text failed its safety check, so nothing was changed: {Path}");
    }

    private int KeyLine() => lines.FindIndex(l => Rules.Current.LayoutKeys.Any(k => l.Text.TrimStart('\'', '"').StartsWith(k, StringComparison.OrdinalIgnoreCase)));

    private void StartLayout()
    {
        lines.Add(new($"{Rules.Current.LayoutKeys[0]}:", lineBreak));
        HasLayout = true;
        entryLines = [];
    }

    private static string Quote(string text) => PlainPattern().IsMatch(text) && !text.EndsWith(' ') ? text : $"'{text.Replace("'", "''")}'";

    /// <summary>The new file. Throws instead of returning anything that changes more than the layout list.</summary>
    public byte[] ToBytes(bool unchangedIsFine = false)
    {
        if (unchangedIsFine && cannotEdit is not null) return Original;
        MustBeEditable();
        var text = new StringBuilder();
        foreach (var l in lines) text.Append(l.Text).Append(l.End);
        if (endsWithoutBreak && lines.Count > 0) text.Length -= lines[^1].End.Length;

        try
        {
            var (layout, others, count) = Read(text.ToString());
            var same = others.Count == otherKeys.Count && others.All(o => otherKeys.TryGetValue(o.Key, out var was) && was.Equals(o.Value));
            if (same && layout.SequenceEqual(Entries) && count == (HasLayout ? 1 : 0))
                return bom ? [.. Bom, .. Utf8.GetBytes(text.ToString())] : Utf8.GetBytes(text.ToString());
        }
        catch (YamlException) { }
        throw new RefusedException($"The new layout failed its safety check, so nothing was changed: {Path}");
    }
}
