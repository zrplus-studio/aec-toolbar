using System.Security.Cryptography;

namespace AecToolbar.Core;

/// <summary>Copies and compares whole folders. Git's own folder is always left alone.</summary>
public static class Folders
{
    public static bool Skip(string folder) => Path.GetFileName(folder).Equals(".git", StringComparison.OrdinalIgnoreCase);

    private static void NoLinks(FileSystemInfo f)
    {
        if (f.LinkTarget is not null) throw new RefusedException($"This toolbar contains a link to another place, which this app can't copy safely: {f.FullName}");
    }

    /// <summary>Files as "folder/name", and the folders that hold them.</summary>
    public static (SortedDictionary<string, string> Files, SortedSet<string> Dirs) List(string root)
    {
        SortedDictionary<string, string> files = new(StringComparer.OrdinalIgnoreCase);
        SortedSet<string> dirs = new(StringComparer.OrdinalIgnoreCase);
        void Walk(DirectoryInfo d, string at)
        {
            foreach (var f in d.GetFiles()) { NoLinks(f); files[at + f.Name] = f.FullName; }
            foreach (var s in d.GetDirectories())
            {
                if (Skip(s.FullName)) continue;
                NoLinks(s);
                dirs.Add(at + s.Name);
                Walk(s, at + s.Name + "/");
            }
        }
        Walk(new(root), "");
        return (files, dirs);
    }

    private static readonly ParallelOptions together = new() { MaxDegreeOfParallelism = 8 };

    private static void Each<T>(IEnumerable<T> items, Action<T> run)
    {
        try { Parallel.ForEach(items, together, run); }
        catch (AggregateException e) { System.Runtime.ExceptionServices.ExceptionDispatchInfo.Throw(e.InnerExceptions[0]); }
    }

    public static void Copy(string from, string to, Func<string, bool>? skipFolder = null)
    {
        List<(FileInfo From, string To)> files = [];
        void Walk(DirectoryInfo d, string into)
        {
            Directory.CreateDirectory(into);
            foreach (var f in d.GetFiles()) { NoLinks(f); files.Add((f, Path.Combine(into, f.Name))); }
            foreach (var s in d.GetDirectories())
            {
                if (Skip(s.FullName) || skipFolder?.Invoke(s.FullName) == true) continue;
                NoLinks(s);
                Walk(s, Path.Combine(into, s.Name));
            }
        }
        Walk(new(from), to);
        Each(files, f => f.From.CopyTo(f.To).IsReadOnly = false);
    }

    public static string Hash(string file)
    {
        using var s = File.OpenRead(file);
        return Convert.ToHexStringLower(SHA256.HashData(s));
    }

    /// <summary>One value that changes when any file in the folder changes.</summary>
    public static string Fingerprint(string root)
    {
        var (files, dirs) = List(root);
        return Convert.ToHexStringLower(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(
            string.Join('\n', files.AsParallel().AsOrdered().WithDegreeOfParallelism(8).Select(f => $"{f.Key}|{Hash(f.Value)}").AsEnumerable().Concat(dirs)))));
    }

    /// <summary>
    /// Makes one folder match another by touching only what differs. New files go in before old ones go out,
    /// each file is swapped in whole, and folders are only removed once empty.
    /// </summary>
    public static void Mirror(string from, string to)
    {
        var (want, wantDirs) = List(from);
        var (have, haveDirs) = List(to);
        foreach (var d in wantDirs) Directory.CreateDirectory(Path.Combine(to, d));
        Each(want, file =>
        {
            var (name, source) = file;
            var target = Path.Combine(to, name);
            if (!have.TryGetValue(name, out var old)) { File.Copy(source, target); return; }
            if (new FileInfo(old).Length == new FileInfo(source).Length && Hash(old) == Hash(source)) return;
            var temp = target + ".new";
            try
            {
                File.Copy(source, temp, overwrite: true);
                File.Replace(temp, target, null);
            }
            finally { File.Delete(temp); }
        });
        foreach (var (name, file) in have) if (!want.ContainsKey(name)) File.Delete(file);
        foreach (var d in haveDirs.Reverse()) if (!wantDirs.Contains(d)) Directory.Delete(Path.Combine(to, d));
    }
}
