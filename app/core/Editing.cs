using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace AecToolbar.Core;

/// <param name="Me">The same person, on another PC.</param>
public sealed record Colleague(string Name, string Pc, bool Unsaved, bool Me);

/// <summary>
/// Notes in the office folder who has the toolbar open, so two people can agree who edits. It never blocks anyone.
/// Each open app rewrites its own small file every minute or so and deletes it on closing. After a crash the note is ignored once it is old.
/// </summary>
public static class Editing
{
    private sealed record Note(string Toolbar, string Name, string Pc, bool Unsaved);
    private static readonly TimeSpan old = TimeSpan.FromMinutes(4), forgotten = TimeSpan.FromDays(1);

    public static string FolderIn(string office) => Path.Combine(office, "editing");
    private static string FileFor(string office, string app) => Path.Combine(FolderIn(office), app + ".json");

    /// <summary>One name for each copy of the app, so nobody is shown their own note.</summary>
    public static string App(string name, string pc, string settings) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{pc}|{name}|{settings}".ToLowerInvariant())))[..16];

    /// <summary>Writes this app's note and returns everyone else with the same toolbar open. A folder that can't be reached or changed is not a problem worth showing.</summary>
    public static List<Colleague> Here(string office, string app, string toolbar, string name, string pc, bool unsaved)
    {
        var mine = FileFor(office, app);
        // The server's clock can differ from this PC's, so ages are measured from the note just written there.
        var now = DateTime.UtcNow;
        try
        {
            if (!Directory.Exists(office)) return [];
            Directory.CreateDirectory(FolderIn(office));
            File.WriteAllText(mine + ".new", JsonSerializer.Serialize(new Note(toolbar, name, pc, unsaved), Office.Json));
            File.Move(mine + ".new", mine, overwrite: true);
            now = File.GetLastWriteTimeUtc(mine);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        List<Colleague> others = [];
        try
        {
            foreach (var f in new DirectoryInfo(FolderIn(office)).GetFiles("*.json").Where(f => !f.FullName.Equals(Path.GetFullPath(mine), StringComparison.OrdinalIgnoreCase)))
                try
                {
                    var age = now - f.LastWriteTimeUtc;
                    if (age > forgotten) f.Delete();
                    if (age > old) continue;
                    if (JsonSerializer.Deserialize<Note>(File.ReadAllText(f.FullName), Office.Json) is { } n && n.Toolbar.Equals(toolbar, StringComparison.OrdinalIgnoreCase))
                        others.Add(new(n.Name, n.Pc, n.Unsaved, n.Name.Equals(name, StringComparison.OrdinalIgnoreCase)));
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        return [.. others.OrderBy(o => o.Name).ThenBy(o => o.Pc)];
    }

    public static void Leave(string office, string app)
    {
        try { File.Delete(FileFor(office, app)); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}
