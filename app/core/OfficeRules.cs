using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace AecToolbar.Core;

/// <summary>A message staff see when they start a Revit command.</summary>
/// <param name="Command">Revit's own name for the command.</param>
/// <param name="Stop">The command can't go ahead. Otherwise the person chooses.</param>
/// <param name="Once">After they carry on, stay quiet until Revit is started again.</param>
/// <param name="Name">What Revit calls the command, for one that is not in the rules file. Empty for the common ones.</param>
public sealed record OfficeRule(string Command, string Message, string Link, bool Stop, bool Once, string Name = "");

/// <summary>A command from Revit's own list, and where it is on the ribbon.</summary>
public sealed record ListedCommand(string Id, string Name, string Where);

/// <summary>
/// Writes each rule as one small script that pyRevit runs just before the command. A script counts as ours only while it is
/// exactly what this app would write, so one that somebody has edited by hand is treated as their own and left alone.
/// </summary>
public static class OfficeRules
{
    // Changing this text turns every saved rule into "somebody's own script". Keep the old text and recognise both if it must change.
    private const string Script = """"
        # -*- coding: utf-8 -*-
        # An office rule made by AEC Toolbar. Change it in the app, under Rules.
        # If you edit this file yourself, the app leaves it alone from then on.
        """Shows an office message just before a Revit command starts."""
        COMMAND = {{COMMAND}}
        NAME = {{NAME}}
        MESSAGE = {{MESSAGE}}
        LINK = {{LINK}}
        STOP = {{STOP}}
        ONCE = {{ONCE}}


        def may_start():
            from System import AppDomain
            from Autodesk.Revit.UI import TaskDialog, TaskDialogCommandLinkId, TaskDialogCommonButtons, TaskDialogResult

            seen = "AECToolbar.Rule." + COMMAND
            if ONCE and AppDomain.CurrentDomain.GetData(seen):
                return True
            box = TaskDialog(NAME)
            box.TitleAutoPrefix = False
            box.MainInstruction = NAME
            box.MainContent = MESSAGE
            if LINK:
                box.AddCommandLink(TaskDialogCommandLinkId.CommandLink1, u"Open the office guide")
            if STOP:
                box.CommonButtons = TaskDialogCommonButtons.Close
            else:
                box.AddCommandLink(TaskDialogCommandLinkId.CommandLink2, u"Carry on")
                box.CommonButtons = TaskDialogCommonButtons.Cancel
            answer = box.Show()
            if answer == TaskDialogResult.CommandLink1:
                try:
                    from pyrevit.framework import Process
                    from System.Diagnostics import ProcessStartInfo
                    start = ProcessStartInfo(LINK)
                    start.UseShellExecute = True
                    Process.Start(start)
                except Exception:
                    TaskDialog.Show(NAME, u"The guide could not be opened: " + LINK)
            if answer == TaskDialogResult.CommandLink2:
                if ONCE:
                    AppDomain.CurrentDomain.SetData(seen, True)
                return True
            return False


        from pyrevit import EXEC_PARAMS

        try:
            allowed = may_start()
        except Exception:
            # A fault in this rule must never get in the way of the command.
            allowed = True
        if not allowed:
            EXEC_PARAMS.event_args.Cancel = True

        """";

    private static readonly Rules.CommandRules rules = Rules.Current.OfficeRules;
    private static readonly string[] around = rules.File.Split("{command}");
    private static readonly Regex name = new($@"^{Regex.Escape(rules.Folder)}/{Regex.Escape(around[0])}({rules.Command}){Regex.Escape(around[1])}(\.\w+)$", RegexOptions.IgnoreCase);

    public static string PathOf(string command) => $"{rules.Folder}/{around[0]}{command}{around[1]}.py";
    private static string? Common(string command) => rules.Commands.FirstOrDefault(c => c.Id == command)?.Name;
    private static string NameOf(OfficeRule r) => Common(r.Command) ?? (r.Name == "" ? r.Command : r.Name);

    public static string Write(OfficeRule r)
    {
        // JSON text with everything unusual escaped is also valid inside a Python u"" string.
        static string Q(string s) => "u" + JsonSerializer.Serialize(s);
        static string B(bool b) => b ? "True" : "False";
        return Script.Replace("\r\n", "\n").Replace("{{COMMAND}}", Q(r.Command)).Replace("{{NAME}}", Q(NameOf(r)))
            .Replace("{{STOP}}", B(r.Stop)).Replace("{{ONCE}}", B(r.Once)).Replace("{{LINK}}", Q(r.Link)).Replace("{{MESSAGE}}", Q(r.Message));
    }

    /// <summary>The rule in a file this app wrote, or null for anything else.</summary>
    public static OfficeRule? Read(string path, byte[] bytes)
    {
        if (bytes.Length > 60_000 || !name.IsMatch(path)) return null;
        var text = Encoding.UTF8.GetString(bytes).Replace("\r\n", "\n");
        string? Value(string key) => Regex.Match(text, $"^{key} = (.*)$", RegexOptions.Multiline) is { Success: true } m ? m.Groups[1].Value : null;
        static string Plain(string? s)
        {
            try { return s is ['u', '"', ..] ? JsonSerializer.Deserialize<string>(s[1..]) ?? "" : ""; } catch (JsonException) { return ""; }
        }
        var r = new OfficeRule(Plain(Value("COMMAND")), Plain(Value("MESSAGE")), Plain(Value("LINK")), Value("STOP") == "True", Value("ONCE") == "True", Plain(Value("NAME")));
        if (Common(r.Command) is not null || r.Name == r.Command) r = r with { Name = "" };
        // The name shown can be reworded in a later version of the app, so it is taken from the file for this comparison.
        return path.Equals(PathOf(r.Command), StringComparison.OrdinalIgnoreCase) && Write(r).Replace($"\nNAME = u{JsonSerializer.Serialize(NameOf(r))}\n", $"\nNAME = {Value("NAME")}\n") == text ? r : null;
    }

    /// <summary>A script exactly as this app writes it, for a rule or for model health.</summary>
    public static bool IsOurs(string path, byte[] bytes) => Read(path, bytes) is not null || ModelHealth.IsOurs(path, bytes);

    private static IEnumerable<(string Path, string File, OfficeRule? Rule)> In(string toolbar)
    {
        var folder = Path.Combine(toolbar, rules.Folder);
        if (!Directory.Exists(folder)) yield break;
        foreach (var f in Directory.GetFiles(folder).Order(StringComparer.OrdinalIgnoreCase))
        {
            var path = $"{rules.Folder}/{Path.GetFileName(f)}";
            if (name.IsMatch(path)) yield return (path, f, Read(path, File.ReadAllBytes(f)));
        }
    }

    public static List<OfficeRule> All(string toolbar) => [.. In(toolbar).Where(x => x.Rule is not null).Select(x => x.Rule!)];
    /// <summary>Commands that already run somebody's own script.</summary>
    public static List<string> Taken(string toolbar) => [.. In(toolbar).Where(x => x.Rule is null).Select(x => name.Match(x.Path).Groups[1].Value)];

    /// <summary>
    /// Every command a rule could watch, from the shortcut lists Revit keeps on this PC, newest Revit first.
    /// Finish and Cancel are left out, because stopping them could trap somebody in an edit mode, and so is Modify, which runs all day.
    /// </summary>
    public static List<ListedCommand> Listed(IEnumerable<string> files)
    {
        var found = new Dictionary<string, ListedCommand>();
        foreach (var f in files)
        {
            XDocument list;
            try { list = XDocument.Load(f); } catch (Exception e) when (e is XmlException or IOException or UnauthorizedAccessException) { continue; }
            foreach (var x in list.Descendants("ShortcutItem"))
            {
                var id = (string?)x.Attribute("CommandId") ?? "";
                if (!Regex.IsMatch(id, $"^{rules.Command}$") || Regex.IsMatch(id, "FINISH|CANCEL|^ID_BUTTON_SELECT$")) continue;
                // "Coordinates:Acquire Coordinates" is a menu and its command. "List: None" is one name.
                var text = Regex.Split(Regex.Replace(((string?)x.Attribute("CommandName") ?? "").Split(';')[0], @"\s+", " ").Trim(), @":(?=\S)")[^1];
                if (text == "" || Regex.IsMatch(text, "^(Finish|Cancel)\\b", RegexOptions.IgnoreCase)) continue;
                var where = string.Join(", ", ((string?)x.Attribute("Paths") ?? "").Split(';')[0].Split('>', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries));
                found.TryAdd(id, new(id, Common(id) ?? text, where));
            }
        }
        return [.. found.Values.OrderBy(c => c.Name, StringComparer.CurrentCultureIgnoreCase)];
    }

    /// <summary>Makes the rules in a folder the ones wanted, and touches nothing else there.</summary>
    public static void Put(string toolbar, List<OfficeRule> want)
    {
        var have = In(toolbar).ToList();
        if (want.GroupBy(r => r.Command).FirstOrDefault(g => g.Count() > 1) is { } twice) throw new RefusedException($"There are two rules for {NameOf(twice.First())}. Keep one.");
        foreach (var r in want)
        {
            if (!Regex.IsMatch(r.Command, $"^{rules.Command}$")) throw new RefusedException($"pyRevit can't watch the command {r.Command}.");
            if (r.Link != "" && !Regex.IsMatch(r.Link, @"^(https?://|\\\\|[a-z]:\\)\S", RegexOptions.IgnoreCase)) throw new RefusedException($"The guide for {NameOf(r)} must be a web address or a file path.");
            if (have.Any(h => h.Rule is null && name.Match(h.Path).Groups[1].Value.Equals(r.Command, StringComparison.OrdinalIgnoreCase))) throw new RefusedException($"This toolbar already has its own script for {NameOf(r)}, so a rule can't be added.");
        }
        foreach (var h in have.Where(h => h.Rule is not null && !want.Contains(h.Rule))) File.Delete(h.File);
        foreach (var r in want.Where(r => !have.Any(h => h.Rule == r)))
        {
            var file = Path.Combine(toolbar, PathOf(r.Command));
            Directory.CreateDirectory(Path.GetDirectoryName(file)!);
            File.WriteAllText(file, Write(r));
        }
        var folder = Path.Combine(toolbar, rules.Folder);
        if (have.Count > 0 && Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any()) Directory.Delete(folder);
    }
}
