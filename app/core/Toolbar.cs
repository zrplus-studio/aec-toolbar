namespace AecToolbar.Core;

/// <summary>A tab, panel, stack, pulldown or button: one folder in the toolbar.</summary>
public sealed class Item(string folder, Item? parent, string id)
{
    public string Folder { get; } = folder;
    public Item? Parent { get; } = parent;
    /// <summary>Its place inside the toolbar, such as "HVA.tab/Sheets.panel". Empty for the toolbar itself.</summary>
    public string Id { get; } = id;
    /// <summary>The folder name, which pyRevit's layout lists use.</summary>
    public string Name { get; } = Path.GetFileNameWithoutExtension(folder);
    public string Suffix { get; } = Path.GetExtension(folder).ToLowerInvariant();
    /// <summary>In the folder but not in the layout, so pyRevit does not show it.</summary>
    public bool Hidden { get; internal set; }
    /// <summary>Every known folder inside, in the order Windows lists them.</summary>
    public List<Item> Children { get; } = [];
    /// <summary>What Revit shows, in order.</summary>
    public List<Slot> Slots { get; } = [];
    public BundleFile Bundle { get; } = new(Path.Combine(folder, Rules.Current.BundleFile));
    public bool IsContainer => Rules.Current.IsContainer(Suffix);
}

/// <summary>One line of a layout. Item is null for a separator, a slide-out, a repeat, or an entry with no folder.</summary>
public sealed record Slot(string Entry, Item? Item);

public sealed record Problem(string Id, string Text);

/// <summary>A pyRevit .extension folder. Opening one only reads it.</summary>
public sealed class Toolbar
{
    public string Folder { get; }
    public Item Root { get; }
    public List<Problem> Problems { get; } = [];

    private Toolbar(string folder)
    {
        Folder = folder;
        Root = Load(folder, null, "");
    }

    public static Toolbar Open(string folder)
    {
        folder = Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder));
        if (!folder.EndsWith(Rules.Current.Root, StringComparison.OrdinalIgnoreCase) || !Directory.Exists(folder))
            throw new RefusedException($"Choose a folder that ends in {Rules.Current.Root}.");
        return new(folder);
    }

    private Item Load(string folder, Item? parent, string id)
    {
        var item = new Item(folder, parent, id);
        if (item.Bundle.Problem is not null) Problems.Add(new(id, item.Bundle.Problem));
        if (!item.IsContainer) return item;
        foreach (var d in Directory.GetDirectories(folder))
        {
            var suffix = Path.GetExtension(d).ToLowerInvariant();
            var inside = id == "" ? Path.GetFileName(d) : $"{id}/{Path.GetFileName(d)}";
            if (Rules.Current.CanHold(item.Suffix, suffix)) item.Children.Add(Load(d, item, inside));
            else if (Rules.Current.IsKnown(suffix)) Problems.Add(new(inside, $"A {suffix} folder can't go inside a {item.Suffix} folder, so it is left alone."));
        }

        if (item.Bundle.Entries.Count == 0)
        {
            item.Slots.AddRange(item.Children.Select(c => new Slot(c.Name, c)));
            return item;
        }
        HashSet<Item> used = [];
        foreach (var entry in item.Bundle.Entries)
        {
            var name = BundleFile.NameOf(entry);
            var child = item.Children.Find(c => c.Name == name);
            if (child is null && !Rules.Current.IsMarker(name)) Problems.Add(new(id, $"The layout lists \"{name}\", but there is no folder with that name."));
            item.Slots.Add(new(entry, child is not null && used.Add(child) ? child : null));
        }
        foreach (var c in item.Children) c.Hidden = !used.Contains(c);
        return item;
    }

    public IEnumerable<Item> All()
    {
        static IEnumerable<Item> Walk(Item i) => i.Children.SelectMany(Walk).Prepend(i);
        return Walk(Root).Skip(1);
    }
}
