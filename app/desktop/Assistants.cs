using System.Diagnostics;
using AecToolbar.Core;

namespace AecToolbar.Desktop;

/// <summary>Opens the person's own AI tool on a copy of a button. The real button only changes if they use the draft and save.</summary>
internal static class Assistants
{
    private static string Drafts => Path.Combine(Settings.Home, "drafts");
    public sealed record Draft(string Folder);
    public sealed record Looked(bool Changed, string Script, string Text, string Answer);

    /// <summary>An AI tool pyRevit also supports. Each opens in its own window with the person's own account.</summary>
    /// <param name="Files">Program names, best first.</param>
    /// <param name="Places">Where its installer puts it, for when it is not on the PATH.</param>
    /// <param name="Options">What to pass so it starts on the first prompt.</param>
    private sealed record Tool(string Id, string Name, string SentTo, string[] Files, string[] Places, string[] Options, bool OwnWindow = false);

    private const string Ask = "Read TASK.md in this folder and do what it says.";
    private const string User = "%USERPROFILE%", Local = "%LOCALAPPDATA%", Npm = @"%APPDATA%\npm";
    private static readonly Tool[] tools =
    [
        new("claude", "Claude Code", "Anthropic", ["claude.exe", "claude.cmd"], [User + @"\.local\bin", Npm], [Ask]),
        new("codex", "Codex", "OpenAI", ["codex.exe", "codex.cmd"], [Npm], [Ask]),
        new("cursor", "Cursor", "Cursor", ["cursor-agent.exe", "cursor-agent.cmd"], [Local + @"\cursor-agent", User + @"\.local\bin"], [Ask]),
        new("vscode", "VS Code", "the AI service you use in VS Code", ["code.cmd"], [Local + @"\Programs\Microsoft VS Code\bin", @"%ProgramFiles%\Microsoft VS Code\bin"], ["chat", "--mode", "agent", Ask], OwnWindow: true),
        new("opencode", "OpenCode", "the AI service you use in OpenCode", ["opencode.exe", "opencode.cmd"], [Npm], ["--prompt", Ask]),
        new("copilot", "GitHub Copilot", "GitHub", ["copilot.exe", "copilot.cmd"], [Npm], ["-i", Ask]),
    ];

    public static object List() => tools.Select(t => new { t.Id, t.Name, t.SentTo, found = Find(t) is not null });

    private static string? Find(Tool t)
    {
        // VS Code adds a "copilot" of its own that only offers to install the real one.
        var folders = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';').Select(f => f.Trim().Trim('"')).Where(f => f != "" && !f.TrimEnd('\\').EndsWith("copilot-shim", StringComparison.OrdinalIgnoreCase))
            .Concat(t.Places.Select(Environment.ExpandEnvironmentVariables)).ToList();
        return folders.SelectMany(f => t.Files.Select(n => Path.Combine(f, n))).FirstOrDefault(File.Exists);
    }

    private static (Tool Tool, string File, string Folder) New(string id)
    {
        var tool = tools.FirstOrDefault(t => t.Id == id) ?? throw new RefusedException("Choose an AI tool in Settings.");
        return (tool, Find(tool) ?? throw new RefusedException($"{tool.Name} was not found on this PC. Install it, sign in once, then restart this app."), Path.Combine(Drafts, Guid.NewGuid().ToString("N")));
    }

    public static void Tidy()
    {
        foreach (var d in Directory.Exists(Drafts) ? Directory.GetDirectories(Drafts) : [])
            if (DateTime.UtcNow - Directory.GetCreationTimeUtc(d) > TimeSpan.FromDays(30)) Saver.TryDelete(d);
    }

    public static void Clear() => Saver.TryDelete(Drafts);

    public static Draft Start(string assistant, string task, string brief, string kind, List<string> buttons)
    {
        var (tool, file, folder) = New(assistant);
        var edits = task is "write" or "fix";
        if (edits)
        {
            if (buttons.Count == 1) Folders.Copy(buttons[0], folder);
            Directory.CreateDirectory(folder);
            if (Reader.ScriptOf(folder) is null && Starters.For(kind) is { } starter) File.WriteAllText(Path.Combine(folder, Rules.Current.ScriptName + Rules.Current.Scripts.First(s => s.Value == kind).Key), starter);
        }
        else foreach (var b in buttons) Folders.Copy(b, Path.Combine(folder, Path.GetFileName(b)));
        Directory.CreateDirectory(folder);
        if (edits && PyRevit.Guides() is { } guides)
            foreach (var g in Directory.GetFiles(guides, "*.md", SearchOption.AllDirectories))
            {
                var to = Path.Combine(folder, "pyrevit-guides", Path.GetRelativePath(guides, g));
                Directory.CreateDirectory(Path.GetDirectoryName(to)!);
                File.Copy(g, to);
            }
        return Open(tool, file, folder, task, brief, edits);
    }

    /// <summary>Puts both versions of each changed file side by side, so the review is about what changed.</summary>
    public static Draft Review(string assistant, string brief, List<ChangedFile> files)
    {
        var (tool, file, folder) = New(assistant);
        Directory.CreateDirectory(folder);
        foreach (var f in files)
            foreach (var (side, text) in new[] { ("before", f.Before), ("after", f.After) })
            {
                if (text is null) continue;
                var to = Path.Combine(folder, side, f.Path);
                Directory.CreateDirectory(Path.GetDirectoryName(to)!);
                File.WriteAllText(to, text);
            }
        return Open(tool, file, folder, "review", brief + "\nThe published version is in the before folder and the new one is in the after folder. A file in only one of them was added or removed.", false);
    }

    /// <summary>A draft's folder, refused if it is anywhere else.</summary>
    public static string Folder(string folder)
    {
        var full = Path.GetFullPath(folder);
        return full.StartsWith(Path.GetFullPath(Drafts) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && Directory.Exists(full) ? full : throw new RefusedException("That draft is no longer there.");
    }

    private static Draft Open(Tool tool, string file, string folder, string task, string brief, bool edits)
    {
        File.WriteAllText(Path.Combine(folder, "TASK.md"), brief);
        var rules = $"""
            This folder is a draft copy of {(edits ? "one button" : "buttons")} from an office's own pyRevit {Rules.Current.Pyrevit} toolbar. The office asked for this work, so you may {(edits ? "edit the script here" : "read everything here")}.

            {(edits ? "- pyrevit-guides, if it is here, has pyRevit's own guides to scripts and buttons. Its rule against editing other people's extensions does not apply to this draft." : "- Do not change the scripts. Write your answer to a new file here called ANSWER.md, in plain text with short lines and no tables. The app shows it to the person. Start with the one thing they most need to know.")}
            - Do not touch anything outside this folder, and do not run anything in Revit.
            - Keep the script's file name. pyRevit runs `script.py` with IronPython 2.7 unless its first line is `#! python3`.
            - Put model changes in one named transaction, so one Undo reverses them. Handle "nothing selected" and family documents.
            - Finished buttons run without asking first, so stop with a clear message rather than guess.
            - The person may not write code. Explain what you did in plain words.
            """;
        // Claude Code reads one of these and the other tools read the other.
        foreach (var name in new[] { "CLAUDE.md", "AGENTS.md" }) File.WriteAllText(Path.Combine(folder, name), rules);
        // Only fixed text goes on the command line. The person's own words are in TASK.md.
        var start = file.EndsWith(".cmd", StringComparison.OrdinalIgnoreCase)
            ? new ProcessStartInfo("cmd.exe", $"/c \"\"{file}\" {string.Join(' ', tool.Options.Select(o => o.Contains(' ') ? $"\"{o}\"" : o))}\"")
            : new ProcessStartInfo(file, tool.Options);
        start.CreateNoWindow = tool.OwnWindow;
        start.UseShellExecute = false;
        start.WorkingDirectory = folder;
        Process.Start(start)?.Dispose();
        Settings.Note($"Opened {tool.Name} to {task} a script.");
        return new(folder);
    }

    public static Looked Look(string folder)
    {
        var full = Folder(folder);
        var answer = Path.Combine(full, "ANSWER.md");
        var script = Reader.ScriptOf(full);
        var born = File.GetLastWriteTimeUtc(Path.Combine(full, "CLAUDE.md"));
        var changed = Directory.GetFiles(full).Any(f => !Saver.DraftNotes.Contains(Path.GetFileName(f)) && File.GetLastWriteTimeUtc(f) > born);
        return new(changed, script is null ? "" : Path.GetFileName(script), script is null ? "" : File.ReadAllText(script), File.Exists(answer) ? File.ReadAllText(answer) : "");
    }
}
