using System.IO.Compression;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

public sealed record Release(int Rev, DateTime Date, string By, string Note, string Audience, string File, string Sha256, Checks? Checks = null);
/// <summary>What was checked before a version went out: script files read, and scripts that passed a test in Revit.</summary>
public sealed record Checks(int Read, int Tested);
public sealed record Current(int Rev, string File, string Sha256);
public sealed record ApprovedPyRevit(string Version, string File, string Sha256, string Signer, string Audience);

/// <summary>The one file office PCs read. Everything else in the office folder is history.</summary>
public sealed record OfficeState
{
    public string Extension { get; init; } = "";
    public Current? Test { get; init; }
    public Current? Everyone { get; init; }
    public List<string> TestPcs { get; init; } = [];
    public bool Report { get; init; } = true;
    /// <summary>Office PCs share which buttons fail. Off until someone turns it on.</summary>
    public bool Errors { get; init; }
    public ApprovedPyRevit? Pyrevit { get; init; }
}

public sealed record PcStatus(string Pc, int Rev, DateTime Seen, string[] Revit, string Pyrevit, bool AllUsers, string Error, string[] Log);
public sealed record MoreTools(string Url, string Icon, string IconDark);

/// <summary>The office's shared folder: published versions, who gets which, and what each PC last reported.</summary>
public sealed class Office(string folder)
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public string Folder { get; } = Path.GetFullPath(folder);
    private string StateFile => Path.Combine(Folder, "current.json");
    private string Releases => Path.Combine(Folder, "releases");
    public string StatusFolder => Path.Combine(Folder, "status");
    public string InstallerFolder => Path.Combine(Folder, "pyrevit");

    private static T Reach<T>(Func<T> run)
    {
        try { return run(); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new RefusedException($"The office folder could not be used. {e.Message}"); }
        catch (JsonException) { throw new RefusedException("A file in the office folder is damaged. Restore it from your server's backup, or choose a new office folder."); }
    }

    public OfficeState State() => Reach(() =>
    {
        if (!Directory.Exists(Folder)) throw new RefusedException($"This folder can't be reached: {Folder}");
        return File.Exists(StateFile) ? JsonSerializer.Deserialize<OfficeState>(File.ReadAllText(StateFile), Json)! : new();
    });

    public List<Release> History() => Reach(() => !Directory.Exists(Releases) ? [] :
        Directory.GetFiles(Releases, "*.json").Select(f => JsonSerializer.Deserialize<Release>(File.ReadAllText(f), Json)!).OrderByDescending(r => r.Rev).ToList());

    /// <summary>Only one person can publish at a time. The lock goes when the app closes, even if it crashes.</summary>
    private T Locked<T>(Func<T> run) => Reach(() =>
    {
        Directory.CreateDirectory(Releases);
        FileStream hold;
        try { hold = new(Path.Combine(Folder, "publishing.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None, 1, FileOptions.DeleteOnClose); }
        catch (IOException) { throw new RefusedException("Someone else is publishing right now. Try again in a minute."); }
        using (hold) return run();
    });

    private static void Write(string file, object value)
    {
        var temp = file + ".new";
        File.WriteAllText(temp, JsonSerializer.Serialize(value, Json));
        File.Move(temp, file, overwrite: true);
    }

    private static string Name(int rev) => rev.ToString("D4");

    /// <summary>Makes a new version from a toolbar. The working toolbar itself is not changed.</summary>
    /// <param name="after">The newest version the person saw. Refused if someone has published since.</param>
    /// <param name="badges">Which items get pyRevit's "new" or "updated" mark, by id.</param>
    public Release Publish(string toolbar, int after, string note, string audience, string by, IReadOnlyDictionary<string, string> badges, MoreTools? moreTools, Checks? checks = null)
    {
        var scratch = Directory.CreateTempSubdirectory("aec-toolbar-").FullName;
        try
        {
            var copy = Path.Combine(scratch, "a", Path.GetFileName(Path.TrimEndingDirectorySeparator(toolbar)));
            Folders.Copy(Toolbar.Open(toolbar).Folder, copy);
            foreach (var (id, badge) in badges)
            {
                var at = Path.GetFullPath(Path.Combine(copy, id));
                if (badge is not ("new" or "updated") || !at.StartsWith(copy + Path.DirectorySeparatorChar) || !Directory.Exists(at)) continue;
                var bundle = new BundleFile(Path.Combine(at, Rules.Current.BundleFile));
                bundle.SetText(Rules.Current.Keys["badge"], badge, Reader.Locale);
                File.WriteAllBytes(bundle.Path, bundle.ToBytes());
            }
            if (moreTools is not null)
            {
                var opened = Saver.Open(copy);
                var tab = opened.Model.Tabs.FirstOrDefault() ?? throw new RefusedException("This toolbar has no tab to publish.");
                opened.Model.Panels.Add(new() { Id = "more-panel", Tab = tab.Id, Name = "More tools", Items = [new() { Id = "more-tools", Kind = "link", Name = "More tools", Tip = "Other tools from the makers of AEC Toolbar.", Target = moreTools.Url, Icon = moreTools.Icon, IconDark = moreTools.IconDark }] });
                var built = Path.Combine(scratch, "b", Path.GetFileName(copy));
                Directory.CreateDirectory(Path.GetDirectoryName(built)!);
                Saver.Build(Toolbar.Open(copy), opened.Model, built);
                copy = built;
            }
            return Add(copy, after, note, audience, by, checks);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new RefusedException($"Nothing was published. {e.Message}"); }
        finally { Saver.TryDelete(scratch); }
    }

    private Release Add(string toolbar, int after, string note, string audience, string by, Checks? checks = null) => Locked(() =>
    {
        var state = State();
        var extension = Path.GetFileName(toolbar);
        if (state.Extension != "" && !state.Extension.Equals(extension, StringComparison.OrdinalIgnoreCase))
            throw new RefusedException($"This office folder already holds {state.Extension}. Use a separate office folder for {extension}.");
        var newest = History().FirstOrDefault()?.Rev ?? 0;
        if (newest != after) throw new RefusedException($"Someone published revision {newest} while you were working. Look at what changed, then publish again.");
        var rev = newest + 1;
        var file = Name(rev) + ".zip";
        var temp = Path.Combine(Releases, file + ".new");
        File.Delete(temp);
        ZipFile.CreateFromDirectory(toolbar, temp, CompressionLevel.Optimal, includeBaseDirectory: false);
        var release = new Release(rev, DateTime.UtcNow, by, note, audience, file, Folders.Hash(temp), checks);
        File.Move(temp, Path.Combine(Releases, file), overwrite: true);
        Send(state with { Extension = extension }, release);
        return release;
    });

    private void Send(OfficeState state, Release r)
    {
        Write(Path.Combine(Releases, Name(r.Rev) + ".json"), r);
        var now = new Current(r.Rev, r.File, r.Sha256);
        Write(StateFile, r.Audience == "everyone" ? state with { Everyone = now } : state with { Test = now });
    }

    public Release SendToEveryone(int rev) => Locked(() =>
    {
        var r = History().Find(r => r.Rev == rev) ?? throw new RefusedException($"Revision {rev} is not in the office folder.");
        if (History()[0].Rev != rev) throw new RefusedException($"Revision {rev} is no longer the newest. Open Publish again.");
        r = r with { Audience = "everyone" };
        Send(State(), r);
        return r;
    });

    /// <summary>Publishes an earlier version again as the newest one.</summary>
    public Release RollBack(int rev, int after, string by)
    {
        var scratch = Directory.CreateTempSubdirectory("aec-toolbar-").FullName;
        try { return Add(Extract(rev, scratch), after, $"Rolled back to revision {rev}.", "everyone", by); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { throw new RefusedException($"Nothing was rolled back. {e.Message}"); }
        finally { Saver.TryDelete(scratch); }
    }

    /// <summary>A version's zip, after checking it is complete.</summary>
    private string Zip(int rev)
    {
        var r = History().Find(r => r.Rev == rev) ?? throw new RefusedException($"Revision {rev} is not in the office folder.");
        var zip = Path.Combine(Releases, Path.GetFileName(r.File));
        if (!File.Exists(zip)) throw new RefusedException($"The files of revision {rev} were deleted from the office folder.");
        return Folders.Hash(zip) == r.Sha256 ? zip : throw new RefusedException($"Revision {rev} is damaged in the office folder.");
    }

    /// <summary>Versions whose files were deleted to save space. They stay in the schedule, but nobody can go back to them.</summary>
    public List<int> WithoutFiles(List<Release> history) => Reach(() => history.Where(r => !File.Exists(Path.Combine(Releases, Path.GetFileName(r.File)))).Select(r => r.Rev).ToList());

    /// <summary>Deletes the files of old versions. Versions that PCs still use are always kept.</summary>
    public int DeleteOldFiles(int keep) => Locked(() =>
    {
        var state = State();
        var history = History();
        var gone = WithoutFiles(history);
        var old = history.Skip(Math.Max(1, keep)).Where(r => !gone.Contains(r.Rev) && r.Rev != state.Test?.Rev && r.Rev != state.Everyone?.Rev).ToList();
        foreach (var r in old) File.Delete(Path.Combine(Releases, Path.GetFileName(r.File)));
        return old.Count;
    });

    public string Extract(int rev, string into) => Reach(() =>
    {
        var to = Path.Combine(into, State().Extension);
        ZipFile.ExtractToDirectory(Zip(rev), to);
        return to;
    });

    /// <summary>Code that differs from the newest version. Nothing before the first one, when everything is new.</summary>
    public List<ChangedFile> ToReview(string toolbar) => Reach(() => History().FirstOrDefault() is { } r ? Review.Changes(Review.FromZip(Zip(r.Rev)), toolbar) : []);

    public ToolbarModel Read(int rev)
    {
        var scratch = Directory.CreateTempSubdirectory("aec-toolbar-").FullName;
        try
        {
            var model = Saver.Open(Extract(rev, scratch)).Model;
            // More tools is added while publishing, so it is not a difference from the working toolbar.
            model.Panels.RemoveAll(p => p.Name == "More tools" && p.Items is [{ Name: "More tools", Kind: "link" }]);
            return model;
        }
        finally { Saver.TryDelete(scratch); }
    }

    public List<ModelHistory> Models() => Reach(() => ModelHealth.Read(StatusFolder));

    public void RemoveModels(IReadOnlyCollection<string> models) => Reach(() => { ModelHealth.Remove(StatusFolder, models); return true; });

    public void ClearModels() => Reach(() => { ModelHealth.Clear(StatusFolder); return true; });

    public ErrorReport Errors() => Reach(() => ButtonErrors.Read(StatusFolder));

    public void ClearErrors() => Reach(() => { ButtonErrors.Clear(StatusFolder); return true; });

    public OfficeState Change(Func<OfficeState, OfficeState> change) => Locked(() =>
    {
        var next = change(State());
        Write(StateFile, next);
        return next;
    });

    public List<PcStatus> Pcs() => Reach(() =>
    {
        if (!Directory.Exists(StatusFolder)) return new List<PcStatus>();
        List<PcStatus> all = [];
        foreach (var f in Directory.GetFiles(StatusFolder, "*.json"))
            try { if (new FileInfo(f).Length < 200_000 && JsonSerializer.Deserialize<PcStatus>(File.ReadAllText(f), Json) is { Pc: not null } p) all.Add(p with { Revit = p.Revit ?? [], Log = p.Log ?? [], Pyrevit = p.Pyrevit ?? "", Error = p.Error ?? "" }); }
            catch (JsonException) { /* Half written. It will be whole at the next look. */ }
        return all;
    });

    /// <summary>Takes PCs off the list and out of the test group. A PC that is still in use comes back at its next sign-in.</summary>
    public void RemovePcs(IReadOnlyCollection<string> pcs)
    {
        bool Named(string pc) => pcs.Contains(pc, StringComparer.OrdinalIgnoreCase);
        Reach(() =>
        {
            foreach (var f in Directory.Exists(StatusFolder) ? Directory.GetFiles(StatusFolder, "*.json") : [])
                if (Named(Path.GetFileNameWithoutExtension(f))) File.Delete(f);
            return true;
        });
        if (State().TestPcs.Any(Named)) Change(s => s with { TestPcs = [.. s.TestPcs.Where(p => !Named(p))] });
    }

    /// <summary>The script that installs the updater. It carries the updater inside, because Intune's own account often can't read office folders.</summary>
    /// <param name="installer">pyRevit's all-users installer, when PCs without pyRevit should get it.</param>
    public string SetUpScript(byte[] updater, (string Url, string Sha256, string Version)? installer)
    {
        if (Regex.IsMatch(Folder, "[\"\\r\\n]")) throw new RefusedException("The office folder's name has characters a script can't use.");
        static string Q(string s) => $"'{s.Replace("'", "''")}'";
        using var stream = typeof(Office).Assembly.GetManifestResourceStream("setup.ps1")!;
        return new StreamReader(stream).ReadToEnd().Replace("\r\n", "\n")
            .Replace("'{{OFFICE}}'", Q(Folder)).Replace("'{{URL}}'", Q(installer?.Url ?? "")).Replace("'{{SHA256}}'", Q(installer?.Sha256 ?? "")).Replace("'{{VERSION}}'", Q(installer?.Version ?? ""))
            .Replace("{{UPDATER}}", Convert.ToBase64String(updater, Base64FormattingOptions.InsertLineBreaks).Replace("\r\n", "\n")).Replace("\n", "\r\n");
    }
}
