using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>Finds Revit names in a script that Revit does not have, which is what AI most often gets wrong.</summary>
/// <remarks>It reads the text and never runs it, so it can't tell what a variable holds. Those cases are marked as not sure.</remarks>
public static partial class ApiCheck
{
    /// <param name="Name">As written, such as DB.Wall.Make.</param>
    /// <param name="Sure">False when another library could have it.</param>
    /// <param name="Missing">The Revit versions that don't have it.</param>
    /// <param name="Like">A real name it may have meant.</param>
    public sealed record Problem(string Name, int Line, bool Sure, List<string> Missing, string? Like);
    public sealed record Result(List<Problem> Problems, List<string> Types);

    private static readonly HashSet<string> dotnet = [.. new[] { typeof(object).Assembly, typeof(SortedSet<>).Assembly, typeof(HashSet<>).Assembly, typeof(Uri).Assembly, typeof(System.Diagnostics.Process).Assembly }.Distinct().SelectMany(a => a.GetExportedTypes()).SelectMany(t => t.GetMembers().Select(m => m.Name).Append(t.Name.Split('`')[0]))];

    public static Result Check(string code, bool csharp, IReadOnlyList<RevitApi> revits)
    {
        Dictionary<(string, bool), Problem> found = [];
        HashSet<string> used = [];
        foreach (var r in revits)
        {
            var one = new Reading(code, csharp, r);
            used.UnionWith(one.Types);
            foreach (var p in one.Problems)
                if (found.TryGetValue((p.Name, p.Sure), out var known)) known.Missing.Add(r.Year);
                else found[(p.Name, p.Sure)] = p;
        }
        return new([.. found.Values.OrderByDescending(p => p.Sure).ThenBy(p => p.Line)], [.. used]);
    }

    private sealed class Reading
    {
        private readonly RevitApi api;
        private readonly string text;
        /// <summary>What a first name stands for: a namespace or type in Revit, or null for something from elsewhere.</summary>
        private readonly Dictionary<string, string?> names = [];
        private readonly List<string> open = [];
        private readonly HashSet<string> own;
        public List<Problem> Problems { get; } = [];
        public HashSet<string> Types { get; } = [];

        public Reading(string code, bool csharp, RevitApi api)
        {
            this.api = api;
            // Blank out comments and strings but keep the length, so line numbers stay right.
            text = (csharp ? CsharpSkip() : PythonSkip()).Replace(code, m => Visible().Replace(m.Value, " "));
            own = [.. (csharp ? CsharpOwn() : PythonOwn()).Matches(text).Select(m => m.Groups["n"].Value)];
            names["Autodesk"] = "Autodesk";
            var elsewhere = csharp ? Usings() : Imports();
            Chains(csharp);
            if (csharp && !elsewhere) NewTypes();
            if (!elsewhere) Loose(csharp);
        }

        private void Add(string name, int at, bool sure, string? full = null)
        {
            if (Problems.Any(p => p.Name == name && p.Sure == sure)) return;
            Problems.Add(new(name, text.AsSpan(0, at).Count('\n') + 1, sure, [api.Year], full is null ? null : api.Like(full)?.Replace(RevitApi.Root + ".", "")));
        }

        /// <summary>True if it uses windows or other libraries, whose names this can't know.</summary>
        private bool Imports()
        {
            var elsewhere = false;
            foreach (Match m in PythonFrom().Matches(text))
            {
                var from = m.Groups["from"].Value;
                foreach (Match n in PythonName().Matches(m.Groups["names"].Value))
                {
                    var (name, called) = (n.Groups["n"].Value, n.Groups["as"].Success ? n.Groups["as"].Value : n.Groups["n"].Value);
                    if (from == RevitApi.Root || from.StartsWith(RevitApi.Root + "."))
                    {
                        if (name == "*") { open.Add(from); continue; }
                        var full = from + "." + name;
                        names[called] = full;
                        if (!api.IsNamespace(full) && !api.IsType(full)) { names[called] = null; if (api.IsNamespace(from)) Add(full.Replace(RevitApi.Root + ".", ""), n.Index + m.Groups["names"].Index, true, full); }
                    }
                    else names[called] = from.Split('.')[0] is "pyrevit" or "rpw" && Rules.Current.Guides.RevitNames.TryGetValue(name, out var is_) ? is_ : null;
                }
                elsewhere |= Elsewhere().IsMatch(from);
            }
            foreach (Match m in PythonImport().Matches(text))
                foreach (var part in m.Groups["names"].Value.Split(','))
                {
                    var words = part.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                    if (words.Length == 0) continue;
                    elsewhere |= Elsewhere().IsMatch(words[0]);
                    if (words is [_, "as", var called]) names[called] = words[0].StartsWith(RevitApi.Root) ? words[0] : null;
                    else if (!words[0].StartsWith("Autodesk")) names[words[0].Split('.')[0]] = null;
                }
            return elsewhere || text.Contains("WPFWindow") || text.Contains("AdWindows");
        }

        private bool Usings()
        {
            var elsewhere = false;
            foreach (Match m in CsharpUsing().Matches(text))
            {
                var what = m.Groups["what"].Value;
                if (m.Groups["as"].Success) names[m.Groups["as"].Value] = what.StartsWith(RevitApi.Root) ? what : null;
                else if (what.StartsWith(RevitApi.Root)) { open.Add(what); if (!api.IsNamespace(what) && !api.IsType(what)) Add(what, m.Index, true); }
                else elsewhere |= what is not ("System" or "System.Collections" or "System.Collections.Generic" or "System.Linq" or "System.Text" or "System.IO" or "System.Diagnostics" or "System.Globalization" or "System.Text.RegularExpressions");
            }
            return elsewhere;
        }

        private string? Meaning(string first) =>
            names.TryGetValue(first, out var n) ? n : own.Contains(first) ? null : open.Select(o => o + "." + first).FirstOrDefault(api.IsType);

        /// <summary>Names that start from something known to be Revit's, such as DB.Wall.Create.</summary>
        private void Chains(bool csharp)
        {
            foreach (Match m in Chain().Matches(text))
            {
                if (csharp && CsharpUsing().Matches(text).Any(u => m.Index >= u.Index && m.Index < u.Index + u.Length)) continue;
                if (Meaning(m.Groups["first"].Value) is not { } at) continue;
                var said = m.Groups["first"].Value;
                if (api.IsType(at)) Types.Add(at);
                foreach (Capture c in m.Groups["next"].Captures)
                {
                    var (next, full) = (c.Value, at + "." + c.Value);
                    said += "." + next;
                    if (next.StartsWith("__") || at == "Autodesk" && next != "Revit") break;
                    if (api.IsType(full)) { Types.Add(at = full); continue; }
                    if (api.IsNamespace(full)) { at = full; continue; }
                    if (!api.IsType(at) || api.Has(at, next) == false) Add(said.Replace(RevitApi.Root + ".", ""), c.Index, true, full);
                    break;
                }
            }
        }

        private void NewTypes()
        {
            foreach (Match m in CsharpNew().Matches(text))
                if (m.Groups["n"].Value is var n && !own.Contains(n) && !dotnet.Contains(n) && !names.ContainsKey(n) && !open.Any(o => api.IsType(o + "." + n)) && open.Count > 0) Add(n, m.Index, false, open[0] + "." + n);
        }

        /// <summary>Members of something unknown. Only a name that no Revit or .NET class has is worth a look.</summary>
        private void Loose(bool csharp)
        {
            var known = Chain().Matches(text).Where(m => names.ContainsKey(m.Groups["first"].Value) || m.Groups["first"].Value is "self" or "this" || open.Any(o => api.IsType(o + "." + m.Groups["first"].Value)) || csharp && dotnet.Contains(m.Groups["first"].Value)).Select(m => (m.Index, End: m.Index + m.Length)).ToList();
            foreach (Match m in Member().Matches(text))
                if (m.Groups["n"].Value is var n && !api.AnyHas(n) && !dotnet.Contains(n) && !own.Contains(n) && !(csharp && text.Contains("System.Linq") && typeof(Enumerable).GetMember(n).Length > 0) && !known.Any(k => m.Index >= k.Index && m.Index < k.End)) Add("." + n, m.Index, false);
        }
    }

    [GeneratedRegex("""[rRbBuU]{0,2}(?:'''[\s\S]*?'''|\"\"\"[\s\S]*?\"\"\"|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|#[^\n]*""")]
    private static partial Regex PythonSkip();
    [GeneratedRegex("""//[^\n]*|/\*[\s\S]*?\*/|\$?@\$?"(?:""|[^"])*"|\$?"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'""")]
    private static partial Regex CsharpSkip();
    [GeneratedRegex(@"[^\r\n]")]
    private static partial Regex Visible();
    [GeneratedRegex(@"^[ \t]*from[ \t]+(?<from>[\w.]+)[ \t]+import[ \t]*(?:\((?<names>[^)]*)\)|(?<names>(?:[^\n\\]|\\\r?\n)*))", RegexOptions.Multiline)]
    private static partial Regex PythonFrom();
    [GeneratedRegex(@"^[ \t]*import[ \t]+(?<names>[^\r\n]+)", RegexOptions.Multiline)]
    private static partial Regex PythonImport();
    [GeneratedRegex(@"(?<n>\w+|\*)(?:\s+as\s+(?<as>\w+))?")]
    private static partial Regex PythonName();
    [GeneratedRegex(@"^(System\.(Windows|Drawing|Net|Data|Xml)|Microsoft|Autodesk\.(Windows|AutoCAD|Dynamo|DesignScript)|clr\.|RevitServices|Revit$|DSCore|wpf|pyrevit\.framework)")]
    private static partial Regex Elsewhere();
    [GeneratedRegex(@"\b(?:def|class)\s+(?<n>\w+)|(?<![\w=!<>])(?:\w+\.)*(?<n>\w+)\s*(?:,\s*[\w.]+\s*)*=(?!=)|\bfor\s+(?<n>\w+)")]
    private static partial Regex PythonOwn();
    [GeneratedRegex(@"\b(?:class|struct|enum|interface|record)\s+(?<n>\w+)|\b(?!(?:new|return|throw|await|is|as|in|else|case)\s)[\w<>\[\],.?]+\s+(?<n>[A-Z]\w*)\s*(?:\(|\{|=|;)")]
    private static partial Regex CsharpOwn();
    [GeneratedRegex(@"^[ \t]*using\s+(?:static\s+)?(?:(?<as>\w+)\s*=\s*)?(?<what>[\w.]+)\s*;", RegexOptions.Multiline)]
    private static partial Regex CsharpUsing();
    [GeneratedRegex(@"\bnew\s+(?<n>[A-Z]\w*)\s*[({<]|\btypeof\s*\(\s*(?<n>[A-Z]\w*)\s*\)|\b(?:as|is)\s+(?<n>[A-Z]\w*)\b(?!\s*\.)")]
    private static partial Regex CsharpNew();
    [GeneratedRegex(@"(?<![\w.)\]])(?<first>[A-Za-z_]\w*)(?:\.(?<next>[A-Za-z_]\w*))+")]
    private static partial Regex Chain();
    [GeneratedRegex(@"\.(?<n>[A-Z][a-z]\w+)\b")]
    private static partial Regex Member();
}
