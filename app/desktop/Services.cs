using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AecToolbar.Core;

namespace AecToolbar.Desktop;

/// <summary>The address and model the person chose for one service.</summary>
public sealed record ServiceChoice(string Address, string Model);

/// <summary>Model services such as LM Studio and OpenRouter. The app talks to these itself, so no other AI tool is needed.</summary>
internal static class Services
{
    private static string KeyFile => Path.Combine(Settings.Home, "ai-keys.json");
    private static readonly Lock gate = new();
    private static CancellationTokenSource? asking;

    public static ModelService? Find(string id) => ModelService.All.FirstOrDefault(s => s.Id == id);
    private static ModelService Need(string id) => Find(id) ?? throw new RefusedException("Choose an AI tool in Settings.");
    private static ServiceChoice Chosen(ModelService s) => Settings.Load().Services.GetValueOrDefault(s.Id) ?? new(s.Address, "");

    public static object View(ModelService s)
    {
        var c = Chosen(s);
        var here = ModelService.IsThisPc(c.Address);
        var host = Uri.TryCreate(c.Address, UriKind.Absolute, out var u) ? u.Host : "";
        return new { s.Id, s.Name, kind = "service", found = c.Model != "", sentTo = here ? $"{s.Name} on this PC" : s.Fixed || host == "" ? s.Name : $"{s.Name} at {host}", service = new { c.Address, c.Model, s.Fixed, usual = s.Address, hasKey = Keys().ContainsKey(s.Id), here } };
    }

    /// <param name="key">Null keeps the saved key and empty removes it.</param>
    public static void Set(string id, string address, string model, string? key)
    {
        var s = Need(id);
        var next = s.Fixed ? s.Address : ModelService.CheckAddress(address);
        // A key belongs to one service, so it never follows a change to a different address.
        if (key is null && !SamePlace(next, Chosen(s).Address)) key = "";
        if (key is not null) Keep(id, key.Trim());
        Settings.Change(p => p with { Services = new(p.Services) { [id] = new(next, model.Trim()) } });
    }

    /// <summary>It is a model on this PC.</summary>
    public static bool IsHere(string id) => Find(id) is { } s && ModelService.IsThisPc(Chosen(s).Address);

    private static bool SamePlace(string a, string b) => Uri.TryCreate(a, UriKind.Absolute, out var x) && Uri.TryCreate(b, UriKind.Absolute, out var y) && x.GetLeftPart(UriPartial.Authority) == y.GetLeftPart(UriPartial.Authority);

    public static Task<List<string>> Models(string id)
    {
        var s = Need(id);
        return s.Models(ModelService.CheckAddress(Chosen(s).Address), Key(id), CancellationToken.None);
    }

    public static async Task Ask(string id, string folder, string task, string brief)
    {
        var s = Need(id);
        var c = Chosen(s);
        if (c.Model == "") throw new RefusedException($"Choose a model for {s.Name} in Settings.");
        folder = Assistants.Folder(folder);
        var edits = task is "write" or "fix";
        using var mine = new CancellationTokenSource();
        Interlocked.Exchange(ref asking, mine);
        try
        {
            var address = ModelService.CheckAddress(c.Address);
            var files = Files(folder);
            // Explaining a script needs no references, and they would slow a model on this PC down.
            var (guides, api) = ("", "");
            if (task != "explain")
            {
                if (PyRevit.Library() is { } library) guides = ScriptGuides.For(library, brief, References.On(id, References.Main), References.On(id, References.Topics), Assistants.Languages(folder).Python);
                api = await Task.Run(() => References.ApiFor(id, brief, folder));
            }
            Task<ModelService.Reply> Send(string guides, string api) => s.Ask(address, Key(id), c.Model, Assistants.RulesForService(folder, edits, guides, api), brief + "\n\n" + files, edits, mine.Token);
            ModelService.Reply reply;
            try { reply = await Send(guides, api); }
            catch (NoRoomException) when (guides + api != "")
            {
                Settings.Note($"{c.Model} had no room for the references, so it was asked without them.");
                reply = await Send("", "");
            }
            if (edits && reply.Script is null) throw new RefusedException("The model answered without a script, so the draft has not changed. Try again, or choose another model.");
            if (reply.Script is { } code)
            {
                var file = Reader.ScriptOf(folder) ?? throw new RefusedException("That draft is no longer there.");
                File.WriteAllText(file, File.ReadAllText(file).Contains("\r\n") ? code.ReplaceLineEndings("\r\n") : code.ReplaceLineEndings("\n"));
            }
            File.WriteAllText(Path.Combine(folder, "ANSWER.md"), reply.Words);
            Settings.Note($"Asked {s.Name} to {task} a script.");
        }
        finally { Interlocked.CompareExchange(ref asking, null, mine); }
    }

    public static void Stop() { try { asking?.Cancel(); } catch (ObjectDisposedException) { } }

    /// <summary>Only code and the button's settings are sent. Other files in a button may be data.</summary>
    private static string Files(string folder)
    {
        var send = Rules.Current.Scripts.Keys.Append(".xaml").ToArray();
        var all = new StringBuilder();
        foreach (var f in Directory.GetFiles(folder, "*", SearchOption.AllDirectories).Order(StringComparer.OrdinalIgnoreCase))
        {
            var name = Path.GetFileName(f);
            if (!send.Contains(Path.GetExtension(f), StringComparer.OrdinalIgnoreCase) && name != Rules.Current.BundleFile) continue;
            all.Append($"File: {Path.GetRelativePath(folder, f)}\n````\n{File.ReadAllText(f)}\n````\n\n");
            if (all.Length > 400_000) throw new RefusedException("These scripts are too long to send in one go. Use an AI tool that opens files, such as Claude Desktop.");
        }
        return all.ToString();
    }

    private static Dictionary<string, string> Keys()
    {
        lock (gate)
            try { return File.Exists(KeyFile) ? JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(KeyFile)) ?? [] : []; }
            catch (JsonException) { return []; }
    }

    private static string? Key(string id)
    {
        if (!Keys().TryGetValue(id, out var locked)) return null;
        try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(locked), null, DataProtectionScope.CurrentUser)); }
        catch (Exception e) when (e is CryptographicException or FormatException) { throw new RefusedException("Windows could not unlock your saved key. Type it again in Settings."); }
    }

    /// <summary>Windows locks each key so only this person's account on this PC can read it.</summary>
    private static void Keep(string id, string key)
    {
        if (key.Any(c => c is < '!' or > '~')) throw new RefusedException("That key has a space or a character that keys don't use. Copy it again.");
        lock (gate)
        {
            var keys = Keys();
            if (key == "") { if (!keys.Remove(id)) return; }
            else keys[id] = Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(key), null, DataProtectionScope.CurrentUser));
            Directory.CreateDirectory(Settings.Home);
            if (keys.Count == 0) File.Delete(KeyFile); else File.WriteAllText(KeyFile, JsonSerializer.Serialize(keys));
        }
    }
}
