using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace AecToolbar.Core;

/// <summary>Every public name in one Revit's API, read from its own files on this PC. Nothing is loaded or run.</summary>
public sealed partial class RevitApi
{
    private sealed record Kind(string Name, string? Base, List<string> Interfaces, HashSet<string> Members);
    private sealed record Entry(string Text, string Summary);

    public const string Root = "Autodesk.Revit";
    private static readonly string[] files = ["RevitAPI", "RevitAPIUI"];
    private static readonly HashSet<string> everyObject = [.. typeof(object).GetMembers().Concat(typeof(Enum).GetMembers()).Select(m => m.Name)];

    private readonly Dictionary<string, Kind> types = [];
    private readonly HashSet<string> namespaces = ["Autodesk"];
    private readonly HashSet<string> members = [];
    private readonly string folder;
    private Dictionary<string, List<Entry>>? entries;

    public string Year { get; }

    /// <param name="folder">Where that Revit is installed.</param>
    public RevitApi(string year, string folder)
    {
        (Year, this.folder) = (year, folder);
        foreach (var f in files) Read(Path.Combine(folder, f + ".dll"));
    }

    public static bool IsIn(string folder) => files.All(f => File.Exists(Path.Combine(folder, f + ".dll")));

    private void Read(string file)
    {
        using var pe = new PEReader(File.OpenRead(file));
        var r = pe.GetMetadataReader();
        foreach (var h in r.TypeDefinitions)
        {
            var t = r.GetTypeDefinition(h);
            if ((t.Attributes & System.Reflection.TypeAttributes.VisibilityMask) is not (System.Reflection.TypeAttributes.Public or System.Reflection.TypeAttributes.NestedPublic)) continue;
            var name = NameOf(r, h)!;
            if (!name.StartsWith(Root + ".")) continue;
            var has = new HashSet<string>();
            static bool Public(System.Reflection.MethodAttributes a) => (a & System.Reflection.MethodAttributes.MemberAccessMask) == System.Reflection.MethodAttributes.Public;
            foreach (var m in t.GetMethods()) if (r.GetMethodDefinition(m) is var d && Public(d.Attributes)) has.Add(r.GetString(d.Name));
            foreach (var f in t.GetFields()) if (r.GetFieldDefinition(f) is var d && (d.Attributes & System.Reflection.FieldAttributes.FieldAccessMask) == System.Reflection.FieldAttributes.Public) has.Add(r.GetString(d.Name));
            foreach (var p in t.GetProperties()) if (r.GetPropertyDefinition(p) is var d && new[] { d.GetAccessors().Getter, d.GetAccessors().Setter }.Any(a => !a.IsNil && Public(r.GetMethodDefinition(a).Attributes))) has.Add(r.GetString(d.Name));
            foreach (var e in t.GetEvents()) has.Add(r.GetString(r.GetEventDefinition(e).Name));
            types[name] = new(name, NameOf(r, t.BaseType), [.. t.GetInterfaceImplementations().Select(i => NameOf(r, r.GetInterfaceImplementation(i).Interface)).OfType<string>()], has);
            members.UnionWith(has);
            for (var ns = r.GetString(t.Namespace); ns != "" && namespaces.Add(ns);) ns = ns.Contains('.') ? ns[..ns.LastIndexOf('.')] : "";
        }
    }

    private static string? NameOf(MetadataReader r, EntityHandle h)
    {
        if (h.IsNil) return null;
        if (h.Kind == HandleKind.TypeDefinition)
        {
            var t = r.GetTypeDefinition((TypeDefinitionHandle)h);
            var name = r.GetString(t.Name).Split('`')[0];
            return t.GetDeclaringType() is { IsNil: false } outer ? NameOf(r, outer) + "." + name : r.GetString(t.Namespace) is { Length: > 0 } ns ? ns + "." + name : name;
        }
        if (h.Kind != HandleKind.TypeReference) return "?";
        var f = r.GetTypeReference((TypeReferenceHandle)h);
        return r.GetString(f.Namespace) + "." + r.GetString(f.Name).Split('`')[0];
    }

    public bool IsNamespace(string name) => namespaces.Contains(name);
    public bool IsType(string name) => types.ContainsKey(name);
    /// <summary>Some class in the API has a member with this name.</summary>
    public bool AnyHas(string member) => members.Contains(member);

    /// <summary>Null when part of the type comes from outside the API, so this can't tell.</summary>
    public bool? Has(string type, string member)
    {
        if (everyObject.Contains(member)) return true;
        var known = true;
        HashSet<string> seen = [];
        var look = new Stack<string>([type]);
        while (look.TryPop(out var name))
        {
            if (!seen.Add(name)) continue;
            if (!types.TryGetValue(name, out var k)) { known &= name is "System.Object" or "System.Enum" or "System.ValueType" or "System.IDisposable" or "System.MulticastDelegate"; continue; }
            if (k.Members.Contains(member) || types.ContainsKey(name + "." + member)) return true;
            if (k.Base is { } b) look.Push(b);
            foreach (var i in k.Interfaces) look.Push(i);
        }
        return known ? false : null;
    }

    /// <summary>The real name most like a wrong one: the same name in another place, or a small slip.</summary>
    public string? Like(string wrong)
    {
        var (home, name) = (wrong[..wrong.LastIndexOf('.')], wrong[(wrong.LastIndexOf('.') + 1)..]);
        if (types.TryGetValue(home, out var type)) 
        {
            var real = type.Members.Where(m => !Accessor().IsMatch(m)).ToList();
            // Revit's own lists often put more in front, such as ALL_MODEL_MARK for MARK.
            return (Nearest(name, real) ?? (name == name.ToUpperInvariant() ? new[] { "ALL_MODEL_", "ALL_MODEL_INSTANCE_" }.Select(f => f + name).FirstOrDefault(real.Contains) ?? (real.Where(m => m.EndsWith("_" + name)).ToList() is [var only] ? only : null) : null)) is { } m ? home + "." + m : null;
        }
        return types.Keys.Where(t => t.EndsWith("." + name)).Order(StringComparer.Ordinal).FirstOrDefault()
            ?? (Nearest(name, types.Keys.Where(t => t.StartsWith(home + ".") && !t[(home.Length + 1)..].Contains('.')).Select(t => t[(home.Length + 1)..])) is { } n ? home + "." + n : null);
    }

    private static string? Nearest(string name, IEnumerable<string> all)
    {
        var limit = Math.Max(1, name.Length / 6);
        var best = all.Where(a => Math.Abs(a.Length - name.Length) <= limit).Select(a => (Name: a, Far: Distance(a.ToLowerInvariant(), name.ToLowerInvariant()))).OrderBy(x => x.Far).ThenBy(x => x.Name, StringComparer.Ordinal).FirstOrDefault();
        return best.Name is not null && best.Far <= limit ? best.Name : null;
    }

    private static int Distance(string a, string b)
    {
        var row = Enumerable.Range(0, b.Length + 1).ToArray();
        for (var i = 1; i <= a.Length; i++)
        {
            var before = row[0];
            row[0] = i;
            for (var j = 1; j <= b.Length; j++) (before, row[j]) = (row[j], Math.Min(Math.Min(row[j], row[j - 1]) + 1, before + (a[i - 1] == b[j - 1] ? 0 : 1)));
        }
        return row[^1];
    }

    // Autodesk's descriptions, which Revit installs beside its files

    private Dictionary<string, List<Entry>> Entries()
    {
        if (entries is not null) return entries;
        Dictionary<string, List<Entry>> all = [];
        foreach (var f in files.Select(f => Path.Combine(folder, f + ".xml")).Where(File.Exists))
        {
            using var x = XmlReader.Create(f, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit });
            string id = "";
            while (x.Read())
            {
                if (x.NodeType != XmlNodeType.Element) continue;
                if (x.Name == "member") id = x.GetAttribute("name") ?? "";
                if (x.Name != "summary" || id.Length < 3) continue;
                using var inner = x.ReadSubtree();
                var words = new StringBuilder();
                while (inner.Read()) if (inner.NodeType is XmlNodeType.Text or XmlNodeType.CDATA) words.Append(inner.Value).Append(' ');
                var name = id[2..].Split('(')[0];
                var type = id[0] == 'T' ? name : name.Contains('.') ? name[..name.LastIndexOf('.')] : name;
                if (!all.TryGetValue(type, out var list)) all[type] = list = [];
                list.Add(new($"{id[0] switch { 'T' => "type", 'M' => "method", 'P' => "property", 'E' => "event", _ => "value" }} {Short(id[2..]).Replace(",", ", ").Replace(".#ctor", ".new")}", Spaces().Replace(words.ToString(), " ").Trim()));
                id = "";
            }
        }
        return entries = all;
    }
    private static string Short(string name) => name.Replace(Root + ".", "");

    /// <summary>The whole reference with one name to a line, so an AI tool can search it. False if this Revit has none.</summary>
    public bool WriteTo(string file)
    {
        var all = Entries();
        if (all.Count == 0) return false;
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        using var w = new StreamWriter(file);
        w.WriteLine($"Revit {Year} API, from Autodesk's reference on this PC. One name to a line. DB is {Root}.DB and UI is {Root}.UI.");
        foreach (var (type, list) in all.OrderBy(e => e.Key, StringComparer.Ordinal))
        {
            if (types.TryGetValue(type, out var k) && k.Base?.StartsWith(Root) == true) w.WriteLine($"type {Short(type)} also has everything in {Short(k.Base)}");
            foreach (var e in list) w.WriteLine(e.Summary == "" ? e.Text : $"{e.Text}: {e.Summary}");
        }
        return true;
    }

    /// <summary>The parts of the reference that fit a request, for models that can't open files.</summary>
    /// <param name="used">Types the script already names. They come first.</param>
    /// <param name="room">The most characters to use.</param>
    public string For(string request, IEnumerable<string> used, int room)
    {
        var words = Words().Matches(request.ToLowerInvariant()).Select(w => w.Value).SelectMany(w => new[] { w, w.EndsWith("ies") ? w[..^3] + "y" : w.TrimEnd('s') }).ToHashSet();
        var asked = types.Keys.Where(t => t.StartsWith(Root + ".DB.") && types[t].Base != "System.Enum" && t[(t.LastIndexOf('.') + 1)..].ToLowerInvariant() is var n && (words.Contains(n) || n.StartsWith("view") && words.Contains(n[4..]))).OrderBy(t => t.Count(c => c == '.')).ThenBy(t => t, StringComparer.Ordinal);
        var all = Entries();
        var text = new StringBuilder();
        var fit = used.Concat(asked).Distinct().ToList();
        // What they are based on comes last, such as Element, which has the parameters.
        for (var i = 0; i < fit.Count; i++) if (types.TryGetValue(fit[i], out var k) && k.Base is { } b && types.ContainsKey(b) && !fit.Contains(b)) fit.Add(b);
        foreach (var type in fit)
        {
            if (!types.TryGetValue(type, out var k) || k.Base == "System.Enum" || !all.TryGetValue(type, out var list)) continue;
            var also = k.Base?.StartsWith(Root) == true ? $" It also has everything in {Short(k.Base)}." : "";
            var part = $"{Short(type)}: {list.FirstOrDefault(e => e.Text.StartsWith("type "))?.Summary}{also}\n{string.Join("\n", list.Where(e => !e.Text.StartsWith("type ")).Select(e => "  " + e.Text.Replace(Short(type) + ".", "")).Distinct())}\n\n";
            // One large type, such as Document, must not push out the others.
            if (part.Length > room / 3) part = part[..part.LastIndexOf('\n', room / 3)] + "\n  (more not shown)\n\n";
            if (text.Length + part.Length > room) break;
            text.Append(part);
        }
        return text.ToString().TrimEnd();
    }

    [GeneratedRegex(@"^(get|set|add|remove|op)_")]
    private static partial Regex Accessor();
    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();
    [GeneratedRegex(@"[a-z]{4,}")]
    private static partial Regex Words();
}
