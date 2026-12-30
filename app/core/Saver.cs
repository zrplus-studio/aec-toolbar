using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>A toolbar as opened, with what is needed to tell whether something else changed it since.</summary>
public sealed record Opened(string Folder, ToolbarModel Model, List<Problem> Problems, string Structure);
/// <param name="Ids">Where each item that was on screen is now.</param>
public sealed record Saved(Opened Opened, Dictionary<string, string> Ids, string Backup);

public static partial class Saver
{
    /// <summary>Files in a draft folder that are instructions, not part of the button.</summary>
    public static readonly string[] DraftNotes = ["TASK.md", "CLAUDE.md", "AGENTS.md", "ANSWER.md"];

    public static Opened Open(string folder)
    {
        var t = Toolbar.Open(folder);
        return new(t.Folder, Reader.Read(t), t.Problems, Structure(t));
    }

    /// <summary>Changes when anything the editor shows changes on disk. Scripts are left out, so people can edit them alongside.</summary>
    private static string Structure(Toolbar t)
    {
        var text = new StringBuilder();
        foreach (var i in t.All().Prepend(t.Root))
        {
            text.Append(i.Id).Append('|').Append(Convert.ToHexString(SHA256.HashData(i.Bundle.Original)));
            foreach (var f in new[] { Rules.Current.Icon, Rules.Current.IconDark }.Select(n => Path.Combine(i.Folder, n)).Where(File.Exists)) text.Append('|').Append(Folders.Hash(f));
            text.Append('\n');
        }
        foreach (var r in OfficeRules.All(t.Folder)) text.Append(r).Append('\n');
        text.Append(ModelHealth.IsOn(t.Folder));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text.ToString())));
    }

    /// <summary>
    /// Builds the edited toolbar in a scratch folder, checks it reads back exactly as shown, backs up the real one,
    /// then copies the differences across. A failure at any point leaves or puts back the original.
    /// </summary>
    public static Saved Save(string folder, ToolbarModel want, string structure, string backups)
    {
        var scratch = Directory.CreateTempSubdirectory("aec-toolbar-").FullName;
        try
        {
            var now = Toolbar.Open(folder);
            if (Structure(now) != structure) throw new RefusedException("Something else changed this toolbar after you opened it. Open it again before you save.");
            var before = Folders.Fingerprint(now.Folder);
            var built = Path.Combine(scratch, Path.GetFileName(now.Folder));
            var ids = Build(now, want, built);
            Replace(now.Folder, built, backups, before, out var backup);
            return new(Open(now.Folder), ids, backup);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new RefusedException($"Windows blocked the save, so the toolbar is as it was. {e.Message}");
        }
        finally { TryDelete(scratch); }
    }

    /// <summary>Puts a backup back, after backing up what is there now.</summary>
    public static Saved Restore(string folder, string from, string backups)
    {
        try
        {
            Replace(Toolbar.Open(folder).Folder, from, backups, null, out var backup);
            return new(Open(folder), [], backup);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            throw new RefusedException($"Windows blocked the restore, so the toolbar is as it was. {e.Message}");
        }
    }

    private static void Replace(string folder, string with, string backups, string? expected, out string backup)
    {
        backup = Backups.Create(folder, backups);
        if (expected is not null && Folders.Fingerprint(backup) != expected) throw new RefusedException("The toolbar changed while it was being saved. Try again.");
        Backups.MarkUnfinished(folder, backups, backup);
        try { Folders.Mirror(with, folder); }
        catch
        {
            Folders.Mirror(backup, folder);
            Backups.ClearUnfinished(folder, backups);
            throw;
        }
        Backups.ClearUnfinished(folder, backups);
    }

    public static void TryDelete(string folder)
    {
        try { Directory.Delete(folder, true); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    [GeneratedRegex(@"[^\p{L}\p{N} _()&+-]")]
    private static partial Regex NotForFolders();
    /// <summary>A folder name Windows and pyRevit both accept.</summary>
    public static string FolderName(string title)
    {
        var s = Regex.Replace(NotForFolders().Replace(title.Replace('\n', ' '), " "), " +", " ").Trim(' ', '-');
        if (s.Length > 50) s = s[..50].Trim();
        return s == "" || Regex.IsMatch(s, "^(con|prn|aux|nul|com[0-9]|lpt[0-9])$", RegexOptions.IgnoreCase) ? $"Item {s}".Trim() : s;
    }

    /// <summary>One thing to place, whatever level it is at.</summary>
    private sealed record Node(string Id, string Name, string Suffix, ItemModel? Item, List<Node> Shown, List<Node> Hidden, string? Entry = null);

    /// <summary>Writes the wanted toolbar to a new folder, taking everything it can from the current one.</summary>
    public static Dictionary<string, string> Build(Toolbar now, ToolbarModel want, string output)
    {
        var rules = Rules.Current;
        var suffixes = new { Tab = rules.Folders[rules.Root][0], Panel = rules.Folders[rules.Folders[rules.Root][0]][0] };
        var items = now.All().ToDictionary(i => i.Id);
        Dictionary<string, (string Name, ItemModel? Item)> was = [];
        void Note(ItemModel i) { was.TryAdd(i.Id, (i.Name, i)); i.Items.Concat(i.Hidden).ToList().ForEach(Note); }
        var model = Reader.Read(now, content: false);
        model.Tabs.ForEach(t => was[t.Id] = (t.Name, null));
        foreach (var p in model.Panels) { was[p.Id] = (p.Name, null); p.Items.Concat(p.Hidden).ToList().ForEach(Note); }

        Dictionary<string, string> ids = [];
        HashSet<string> placed = [];

        Node FromItem(ItemModel i) => i.Kind == "separator" ? new(i.Id, "", "", i, [], [], i.Entry ?? rules.Markers.Separator + "--")
            : new(i.Id, i.Name, items.TryGetValue(i.Id, out var old) ? old.Suffix : i.Suffix ?? rules.Suffixes[i.Kind], i, [.. i.Items.Select(FromItem)], [.. i.Hidden.Select(FromItem)]);
        List<Node> tabs = [.. want.Tabs.Select(t =>
        {
            Node FromPanel(PanelModel p) => new(p.Id, p.Name, suffixes.Panel, null, [.. p.Items.Select(FromItem)], [.. p.Hidden.Select(FromItem)]);
            var mine = want.Panels.Where(p => p.Tab == t.Id).ToList();
            var shown = mine.Where(p => !p.Off).Select(FromPanel).ToList();
            // Layout lines that are not panels are not on screen, so carry them over at the end.
            if (items.TryGetValue(t.Id, out var tab)) shown.AddRange(tab.Slots.Where(s => s.Item is null).Select((s, n) => new Node($"{t.Id}#{n}", "", "", null, [], [], s.Entry)));
            return new Node(t.Id, t.Name, suffixes.Tab, null, shown, [.. mine.Where(p => p.Off).Select(FromPanel)]);
        })];

        CopyOwn(now.Root, output);
        PutAll(tabs, now.Root, output, "");
        OfficeRules.Put(output, want.Rules);
        ModelHealth.Put(output, want.Health);
        var check = Toolbar.Open(output);
        if (!Same(Reader.Read(check, content: false), want)) throw new RefusedException("The new toolbar did not read back the way it looks here, so nothing was changed. Please report this.");
        return ids;

        void CopyOwn(Item from, string to) => Folders.Copy(from.Folder, to, d => from.Children.Any(c => c.Folder.Equals(d, StringComparison.OrdinalIgnoreCase)));

        void PutAll(List<Node> nodes, Item? source, string into, string at)
        {
            var real = nodes.Where(n => n.Entry is null).ToList();
            Dictionary<Node, string> names = [];
            HashSet<string> taken = new(StringComparer.OrdinalIgnoreCase);
            // Items staying put keep their folder names, even if two share one. Newcomers get a free name.
            foreach (var n in real)
                if (items.TryGetValue(n.Id, out var i) && i.Parent == source && !RenamesFolder(n, i)) taken.Add(names[n] = i.Name);
            foreach (var n in real.Where(n => !names.ContainsKey(n)))
            {
                var name = items.TryGetValue(n.Id, out var i) && !RenamesFolder(n, i) ? i.Name : FolderName(n.Name);
                var free = name;
                for (var k = 2; !taken.Add(free); k++) free = $"{name} {k}";
                names[n] = free;
            }
            foreach (var n in real)
            {
                var folder = Path.Combine(into, names[n] + (items.TryGetValue(n.Id, out var i) ? Path.GetExtension(i.Folder) : n.Suffix));
                Put(n, folder, $"{at}{Path.GetFileName(folder)}");
            }
        }

        // A tab with no title of its own shows its folder name, so renaming it means renaming the folder.
        bool RenamesFolder(Node n, Item i) => i.Suffix == suffixes.Tab && n.Name != was[n.Id].Name && i.Bundle.Text(rules.Keys["title"], Reader.Locale) is null;

        void Put(Node n, string folder, string id)
        {
            if (!placed.Add(n.Id)) throw new RefusedException($"{n.Name} is on the toolbar twice, so nothing was changed.");
            ids[n.Id] = id;
            var old = items.GetValueOrDefault(n.Id);
            var before = old is null ? (Name: "", Item: null) : was[n.Id];
            if (old is null) Directory.CreateDirectory(folder); else CopyOwn(old, folder);
            var bundle = new BundleFile(Path.Combine(folder, rules.BundleFile));

            var folderTitle = Path.GetFileNameWithoutExtension(folder);
            if (old is null ? n.Name != folderTitle || n.Suffix != suffixes.Tab : (n.Name != before.Name && !RenamesFolder(n, old)) || (before.Name == old.Name && n.Name != folderTitle))
                bundle.SetText(rules.Keys["title"], n.Name, Reader.Locale);
            if (n.Item is { } item)
            {
                if (item.Tip != (before.Item?.Tip ?? "")) bundle.SetText(rules.Keys["tooltip"], item.Tip, Reader.Locale);
                if (item.Kind is "link" or "file" && item.Target != (before.Item?.Target ?? "")) bundle.SetText(rules.Keys["link"], item.Target, Reader.Locale);
                if (item.Kind is "link" or "file" && old is null) bundle.SetText(rules.Keys["context"], rules.NoProjectNeeded, Reader.Locale);
                Picture(item.Icon, before.Item?.Icon ?? "", Path.Combine(folder, rules.Icon));
                Picture(item.IconDark ?? "", before.Item?.IconDark ?? "", Path.Combine(folder, rules.IconDark));
                Script(item, folder, old is null);
            }

            if (n.Shown.Count + n.Hidden.Count > 0 || old?.IsContainer == true)
            {
                PutAll([.. n.Shown, .. n.Hidden], old, folder, id + "/");
                Layout(n, old, folder, bundle);
            }
            if (!bundle.Exists && bundle.IsEmpty) return;
            var bytes = bundle.ToBytes(unchangedIsFine: true);
            if (!bundle.Exists || !bytes.AsSpan().SequenceEqual(bundle.Original)) File.WriteAllBytes(bundle.Path, bytes);
        }

        void Layout(Node n, Item? old, string folder, BundleFile bundle)
        {
            string NameFor(Node c) => Path.GetFileNameWithoutExtension(ids[c.Id].Split('/')[^1]);
            var entries = n.Shown.Select(c =>
            {
                if (c.Entry is not null) return (c.Entry, (string?)null);
                var name = NameFor(c);
                if (!items.TryGetValue(c.Id, out var i)) return (name, null);
                var slot = i.Parent!.Slots.FindIndex(s => s.Item == i);
                // Keep the line as written, unless its [title:…] would hide a new name.
                if (slot < 0 || i.Parent.Bundle.Entries.Count == 0 || name != i.Name || (c.Name != was[c.Id].Name && i.Parent.Slots[slot].Entry != i.Name)) return (name, null);
                return (i.Parent.Slots[slot].Entry, i.Parent.Bundle.Written(slot));
            }).ToList();
            if (n.Shown.Count == 0 && n.Hidden.Count > 0) throw new RefusedException($"Keep at least one button in {n.Name}, or hide all of it. pyRevit shows hidden buttons again when nothing is listed.");
            if (bundle.Entries.Count == 0)
            {
                // With no list, pyRevit shows everything in folder order. Leave it that way if that is what is wanted.
                var natural = Directory.GetDirectories(folder).Where(d => rules.CanHold(n.Suffix, Path.GetExtension(d).ToLowerInvariant())).Select(Path.GetFileNameWithoutExtension);
                if (old is not null && n.Hidden.Count == 0 && natural.SequenceEqual(entries.Select(e => e.Item1))) return;
                if (entries.Count == 0) return;
            }
            bundle.SetLayout(entries);
        }

        static void Picture(string wanted, string before, string file)
        {
            if (wanted == before) return;
            if (wanted == "") { File.Delete(file); return; }
            const string png = "data:image/png;base64,";
            if (!wanted.StartsWith(png)) throw new RefusedException("An icon must be a PNG picture.");
            var bytes = Convert.FromBase64String(wanted[png.Length..]);
            if (!bytes.AsSpan().StartsWith((byte[])[0x89, 0x50, 0x4E, 0x47])) throw new RefusedException("An icon must be a PNG picture.");
            File.WriteAllBytes(file, bytes);
        }

        static void Script(ItemModel item, string folder, bool isNew)
        {
            var current = Reader.ScriptOf(folder);
            if (item.Source is { } source && Directory.Exists(source))
            {
                var keep = DraftNotes.Append(Rules.Current.BundleFile).Append(Rules.Current.Icon).Append(Rules.Current.IconDark).ToArray();
                foreach (var f in Directory.GetFiles(source))
                    if (!keep.Contains(Path.GetFileName(f), StringComparer.OrdinalIgnoreCase)) File.Copy(f, Path.Combine(folder, Path.GetFileName(f)), true);
            }
            else if (item.Source is not null)
            {
                var kind = Path.GetExtension(item.Source).ToLowerInvariant();
                if (!Rules.Current.Scripts.TryGetValue(kind, out var is_) || is_ != item.Kind) throw new RefusedException($"{Path.GetFileName(item.Source)} is not the right kind of file for {item.Name}.");
                if (!File.Exists(item.Source)) throw new RefusedException($"This file is no longer there: {item.Source}");
                if (current is not null) File.Delete(current);
                File.Copy(item.Source, Path.Combine(folder, Rules.Current.ScriptName + kind), true);
            }
            else if (isNew && Starters.For(item.Kind) is { } starter)
                File.WriteAllText(Path.Combine(folder, Rules.Current.ScriptName + Rules.Current.Scripts.First(s => s.Value == item.Kind).Key), starter);
        }
    }

    /// <summary>Compares everything on screen: order, names, descriptions, links, icons and what is hidden.</summary>
    private static bool Same(ToolbarModel a, ToolbarModel b)
    {
        static string One(ItemModel i) => i.Kind == "separator" ? $"<{i.Entry ?? Rules.Current.Markers.Separator + "--"}>"
            : $"[{(i.IsGroup ? i.Kind : "")}|{Reader.Clean(i.Name)}|{Reader.Clean(i.Tip)}|{(i.Kind is "link" or "file" ? i.Target : "")}|{i.Icon}|{i.IconDark}|{string.Concat(i.Items.Select(One))}|{string.Concat(i.Hidden.Select(One).Order())}]";
        static string All(ToolbarModel m) => string.Concat(m.Tabs.Select(t => (t, Text: Reader.Clean(t.Name) + string.Concat(m.Panels.Where(p => p.Tab == t.Id && !p.Off).Select(Panel))
            + "|" + string.Concat(m.Panels.Where(p => p.Tab == t.Id && p.Off).Select(Panel).Order()))).Select(x => x.Text).Order());
        static string Panel(PanelModel p) => $"({Reader.Clean(p.Name)}|{string.Concat(p.Items.Select(One))}|{string.Concat(p.Hidden.Select(One).Order())})";
        return All(a) == All(b) && a.Health == b.Health && a.Rules.OrderBy(r => r.Command).SequenceEqual(b.Rules.OrderBy(r => r.Command));
    }

    /// <summary>
    /// Gives items from an older copy the ids of the same items now, so a moved button shows as moved
    /// rather than as one removed and one added.
    /// </summary>
    public static void MatchIds(ToolbarModel older, ToolbarModel now)
    {
        static IEnumerable<ItemModel> Deep(IEnumerable<ItemModel> items) => items.SelectMany(i => Deep(i.Items.Concat(i.Hidden)).Prepend(i));
        static List<(string Id, Action<string> Set)> List(ToolbarModel m)
        {
            List<(string, Action<string>)> all = [];
            foreach (var t in m.Tabs) all.Add((t.Id, v => { foreach (var p in m.Panels.Where(p => p.Tab == t.Id)) p.Tab = v; t.Id = v; }));
            foreach (var p in m.Panels) all.Add((p.Id, v => p.Id = v));
            foreach (var i in Deep(m.Panels.SelectMany(p => p.Items.Concat(p.Hidden))).Where(i => i.Kind != "separator")) all.Add((i.Id, v => i.Id = v));
            return all;
        }
        static string Leaf(string id) => id.Split('/')[^1].ToLowerInvariant();
        var current = List(now).Select(x => x.Id).ToList();
        var old = List(older);
        var gone = old.Select(o => o.Id).ToHashSet();
        var free = current.Where(c => !gone.Contains(c)).GroupBy(Leaf).ToDictionary(g => g.Key, g => g.ToList());
        foreach (var group in old.Where(o => !current.Contains(o.Id)).GroupBy(o => Leaf(o.Id)))
            if (group.Count() == 1 && free.TryGetValue(group.Key, out var found) && found.Count == 1) group.First().Set(found[0]);
    }
}

public sealed record BackupInfo(string Id, DateTime When, string Folder);

public static class Backups
{
    public const int Keep = 30;
    private const string Stamp = "yyyy-MM-dd HH.mm.ss.fff";

    private static string For(string toolbar, string backups)
    {
        var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(Path.TrimEndingDirectorySeparator(Path.GetFullPath(toolbar)).ToLowerInvariant())))[..8];
        return Path.Combine(Path.GetFullPath(backups), $"{Path.GetFileNameWithoutExtension(toolbar)} {key}");
    }

    public static string Create(string toolbar, string backups)
    {
        var home = For(toolbar, backups);
        if ((home + Path.DirectorySeparatorChar).StartsWith(toolbar + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new RefusedException("Backups can't be kept inside the toolbar.");
        var temp = Path.Combine(home, "unfinished");
        Saver.TryDelete(temp);
        Folders.Copy(toolbar, Path.Combine(temp, Path.GetFileName(toolbar)));
        var name = DateTime.Now.ToString(Stamp);
        while (Directory.Exists(Path.Combine(home, name))) { Thread.Sleep(2); name = DateTime.Now.ToString(Stamp); }
        Directory.Move(temp, Path.Combine(home, name));
        foreach (var old in List(toolbar, backups).Skip(Keep)) Saver.TryDelete(Path.GetDirectoryName(old.Folder)!);
        return Path.Combine(home, name, Path.GetFileName(toolbar));
    }

    public static List<BackupInfo> List(string toolbar, string backups)
    {
        var home = new DirectoryInfo(For(toolbar, backups));
        if (!home.Exists) return [];
        return [.. home.GetDirectories()
            .Select(d => (d, ok: DateTime.TryParseExact(d.Name, Stamp, null, System.Globalization.DateTimeStyles.None, out var when), when, inside: d.GetDirectories().FirstOrDefault()?.FullName))
            .Where(x => x.ok && x.inside is not null).OrderByDescending(x => x.when).Select(x => new BackupInfo(x.d.Name, x.when, x.inside!))];
    }

    /// <summary>Keeps only the newest backup of every toolbar. A toolbar whose last save did not finish is left alone.</summary>
    public static int KeepNewest(string backups)
    {
        var count = 0;
        foreach (var home in Directory.Exists(backups) ? Directory.GetDirectories(backups) : [])
        {
            if (File.Exists(Path.Combine(home, "saving.txt"))) continue;
            foreach (var old in Directory.GetDirectories(home).Where(d => DateTime.TryParseExact(Path.GetFileName(d), Stamp, null, System.Globalization.DateTimeStyles.None, out _)).OrderDescending(StringComparer.Ordinal).Skip(1)) { Saver.TryDelete(old); count++; }
        }
        return count;
    }

    private static string Unfinished(string toolbar, string backups) => Path.Combine(For(toolbar, backups), "saving.txt");
    internal static void MarkUnfinished(string toolbar, string backups, string backup) => File.WriteAllText(Unfinished(toolbar, backups), Path.GetFileName(Path.GetDirectoryName(backup)!));
    internal static void ClearUnfinished(string toolbar, string backups) => File.Delete(Unfinished(toolbar, backups));
    /// <summary>The backup to go back to if the PC stopped in the middle of a save.</summary>
    public static string? Interrupted(string toolbar, string backups) => File.Exists(Unfinished(toolbar, backups)) ? File.ReadAllText(Unfinished(toolbar, backups)).Trim() : null;
}
