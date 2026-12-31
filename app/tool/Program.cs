using AecToolbar.Core;

// For developers: looks at a toolbar, or makes many random edits to a COPY of one to look for problems.
Console.OutputEncoding = System.Text.Encoding.UTF8;
try
{
    switch (args)
    {
        case ["show", var folder]:
            var o = Saver.Open(folder);
            foreach (var t in o.Model.Tabs)
            {
                Console.WriteLine($"{t.Name} [Tab]");
                foreach (var p in o.Model.Panels.Where(p => p.Tab == t.Id)) { Console.WriteLine($"  {One(p.Name)} [Panel]{(p.Off ? " hidden" : "")}"); Show(p.Items, 2, ""); Show(p.Hidden, 2, " hidden"); }
            }
            foreach (var p in o.Problems) Console.WriteLine($"! {p.Id}: {p.Text}");
            return 0;
        case ["shuffle", var folder, var times, var seed]:
            Shuffle(folder, int.Parse(times), new Random(int.Parse(seed)));
            return 0;
        case ["names", var revit, var folder]:
            // Working scripts should give almost no problems, so each one shown here is probably a false alarm.
            var api = new RevitApi(Path.GetFileName(revit), revit);
            var count = 0;
            foreach (var f in Directory.GetFiles(folder, "*", SearchOption.AllDirectories).Where(f => f.EndsWith(".py") || f.EndsWith(".cs")))
            {
                count++;
                foreach (var p in ApiCheck.Check(File.ReadAllText(f), f.EndsWith(".cs"), [api]).Problems) Console.WriteLine($"{(p.Sure ? "WRONG" : "maybe")} {p.Name}{(p.Like is null ? "" : $" -> {p.Like}")}  {Path.GetRelativePath(folder, f)}:{p.Line}");
            }
            Console.WriteLine($"{count} scripts checked");
            return 0;
        default:
            Console.WriteLine("ribbon show <toolbar>\nribbon names <Revit folder> <folder of scripts>\nribbon shuffle <copy of a toolbar> <times> <seed>");
            return 2;
    }
}
catch (RefusedException e)
{
    Console.Error.WriteLine(e.Message);
    return 1;
}

static string One(string s) => s.Replace("\n", " ");
static void Show(List<ItemModel> items, int depth, string note)
{
    foreach (var i in items)
    {
        Console.WriteLine($"{new string(' ', depth * 2)}{(i.Kind == "separator" ? i.Entry : $"{One(i.Name)} [{i.Suffix}]")}{note}");
        Show(i.Items, depth + 1, "");
        Show(i.Hidden, depth + 1, " hidden");
    }
}

static void Shuffle(string folder, int times, Random random)
{
    var backups = Path.Combine(Path.GetTempPath(), "aec-toolbar-shuffle");
    int saved = 0, refused = 0;
    var watch = System.Diagnostics.Stopwatch.StartNew();
    for (var n = 0; n < times; n++)
    {
        var o = Saver.Open(folder);
        List<(List<ItemModel> List, string Kind)> lists = [];
        void Walk(List<ItemModel> l, string kind) { lists.Add((l, kind)); foreach (var i in l.Where(i => i.IsGroup)) Walk(i.Items, i.Kind); }
        foreach (var p in o.Model.Panels) Walk(p.Items, "panel");
        for (var k = 0; k < 4; k++)
        {
            var (from, _) = lists[random.Next(lists.Count)];
            if (from.Count < 3) continue;
            var item = from[random.Next(from.Count)];
            if (random.Next(5) == 0 && item.Kind != "separator") { item.Name = $"Name \"{random.Next(999)}\": é"; continue; }
            var (to, kind) = lists[random.Next(lists.Count)];
            if (item.IsGroup && kind != "panel" || kind == "stack" && (to.Count > 2 || item.Kind == "separator")) continue;
            from.Remove(item);
            to.Insert(random.Next(to.Count + 1), item);
        }
        try { Saver.Save(folder, o.Model, o.Structure, backups); saved++; }
        catch (RefusedException e) { refused++; Console.WriteLine($"{n}: {e.Message}"); }
    }
    Console.WriteLine($"saved {saved}, refused {refused}, {watch.ElapsedMilliseconds / Math.Max(1, times)} ms each");
}
