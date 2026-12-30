using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Json = System.Collections.Generic.Dictionary<string, object>;

namespace AecToolbar.Updater
{
    /// <summary>
    /// When the office turns it on, pyRevit notes each button run in a folder on this PC. Only failures and run counts from
    /// the office's own toolbar go to the office folder, after names, paths and model names are taken out.
    /// </summary>
    internal static partial class Program
    {
        private const int KeepDays = 30;
        private static Json Telemetry()
        {
            using (var s = typeof(Program).Assembly.GetManifestResourceStream("rules.json")) using (var r = new StreamReader(s))
                return Part((Json)json.DeserializeObject(r.ReadToEnd()), "telemetry");
        }

        private static string ConfigFile => Environment.GetEnvironmentVariable("AEC_TOOLBAR_CONFIG") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"pyRevit\pyRevit_config.ini");

        private static Dictionary<string, string> Section(string name)
        {
            var all = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var here = false;
            foreach (var l in File.Exists(ConfigFile) ? File.ReadAllLines(ConfigFile) : new string[0])
            {
                if (l.TrimStart().StartsWith("[")) { here = l.Trim() == $"[{name}]"; continue; }
                var at = l.IndexOf('=');
                if (here && at > 0) all[l.Substring(0, at).Trim()] = l.Substring(at + 1).Trim().Trim('"').Replace(@"\\", @"\");
            }
            return all;
        }

        private static void ShareErrors(string office, Json current, Copy pyrevit)
        {
            var mine = Path.Combine(home, "button-errors");
            var on = Is(current, "errors");
            var state = State();
            if (!on && !Directory.Exists(mine) && Text(state, "id") == "") return;
            var rules = Telemetry();
            var config = Section(Text(rules, "section"));
            string Setting(string key) => config.TryGetValue(Text(rules, key), out var v) ? v : "";
            var active = Setting("active").Equals("true", StringComparison.OrdinalIgnoreCase);
            var ours = Setting("folder").Equals(mine, StringComparison.OrdinalIgnoreCase);
            if (Text(state, "id") == "") { state["id"] = Guid.NewGuid().ToString("N"); SaveState(state); }
            // Named by a random number, so the file does not say whose PC it is.
            var file = Path.Combine(office, "status", "errors", Text(state, "id") + ".json");

            if (!on)
            {
                if (File.Exists(file)) File.Delete(file);
                if (RevitIsOpen()) return;
                if (active && ours) { Tell(pyrevit, Text(rules, "turnOff")); log.Add("Stopped noting button errors."); }
                if (Directory.Exists(mine)) Directory.Delete(mine, true);
                state.Remove("id");
                SaveState(state);
                return;
            }
            if (Setting("server") != "" || (Setting("folder") != "" && !ours)) { log.Add("pyRevit's own usage records are already set up on this PC, so button errors are not shared."); return; }
            if (!active || !ours || !Directory.Exists(mine))
            {
                if (RevitIsOpen()) { log.Add("Revit is open, so noting button errors waits for the next sign-in."); return; }
                Directory.CreateDirectory(mine);
                Tell(pyrevit, Text(rules, "setFolder").Replace("<folder>", $"\"{mine}\""));
                Tell(pyrevit, Text(rules, "turnOn"));
                log.Add("Button errors are now shared with the office, without names.");
            }
            var text = json.Serialize(Summary(mine, Text(current, "extension"), rules, state));
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            File.WriteAllText(file, text, new UTF8Encoding(false));
        }

        private static void Tell(Copy pyrevit, string arguments)
        {
            var tool = Environment.GetEnvironmentVariable("AEC_TOOLBAR_CLI") ?? Path.Combine(pyrevit.Folder, @"bin\pyrevit.exe");
            if (!File.Exists(tool) || Start(tool, arguments, 60) != 0) throw new Problem("pyRevit did not accept the setting for button errors.");
        }

        private sealed class Fault { public string Button, What, Text, Last; public int Count, Rev; public SortedSet<string> Revit = new SortedSet<string>(); }

        private static Json Summary(string folder, string extension, Json rules, Json state)
        {
            var toolbar = Path.Combine(home, "toolbars", extension) + "\\";
            var fine = ((object[])rules["notErrors"]).Cast<int>().ToList();
            var installs = Installs(state);
            var runs = new Dictionary<string, object>();
            var faults = new Dictionary<string, Fault>();
            foreach (var f in Directory.GetFiles(folder, Text(rules, "files")))
            {
                if (DateTime.UtcNow - File.GetLastWriteTimeUtc(f) > TimeSpan.FromDays(KeepDays)) { File.Delete(f); continue; }
                object[] records;
                try { records = new FileInfo(f).Length > 9_000_000 ? null : json.DeserializeObject(File.ReadAllText(f)) as object[]; }
                catch (Exception e) when (e is IOException || e is ArgumentException || e is InvalidOperationException) { continue; /* Revit is writing it. */ }
                foreach (var r in (records ?? new object[0]).OfType<Json>())
                {
                    var script = Text(r, "scriptpath").Replace('/', '\\');
                    if (!script.StartsWith(toolbar, StringComparison.OrdinalIgnoreCase)) continue;
                    var button = Path.GetDirectoryName(script).Substring(toolbar.Length).Replace('\\', '/');
                    runs[button] = runs.TryGetValue(button, out var n) ? (int)n + 1 : 1;
                    if (fine.Contains(Number(r, "resultcode"))) continue;
                    var at = DateTime.TryParse(Text(r, "timestamp"), CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var t) ? t : File.GetLastWriteTimeUtc(f);
                    var (what, text) = Shorten(Clean(Text(Part(r, "trace"), "message"), r, toolbar), Number(r, "resultcode"));
                    var rev = installs.Where(i => i.At <= at).Select(i => i.Rev).DefaultIfEmpty(installs.Count > 0 ? installs[0].Rev : Number(state, "rev")).Last();
                    var key = $"{button}\n{rev}\n{Regex.Replace(what, @"\d+", "#")}";
                    if (!faults.TryGetValue(key, out var fault)) { if (faults.Count >= 100) continue; faults[key] = fault = new Fault { Button = button, Rev = rev, Last = "" }; }
                    fault.Count++;
                    var day = at.ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                    if (string.CompareOrdinal(day, fault.Last) >= 0) { fault.Last = day; fault.What = what; fault.Text = text; }
                    if (Text(r, "revit") != "") fault.Revit.Add(Text(r, "revit"));
                }
            }
            return new Json
            {
                ["seen"] = DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), ["runs"] = runs,
                ["errors"] = faults.Values.Select(x => new Json { ["button"] = x.Button, ["what"] = x.What, ["text"] = x.Text, ["count"] = x.Count, ["last"] = x.Last, ["rev"] = x.Rev, ["revit"] = x.Revit.ToArray() }).ToArray(),
            };
        }

        /// <summary>Takes out who, which model and where. An error can still quote other text from a model, which the app says before this is turned on.</summary>
        private static string Clean(string text, Json r, string toolbar)
        {
            string Out(string s, string what, string with) => what.Length < 3 ? s : Regex.Replace(s, Regex.Escape(what), m => with, RegexOptions.IgnoreCase);
            text = text.Replace("\r\n", "\n");
            text = Out(text, toolbar, "");
            text = Out(text, Text(r, "docpath"), "[model]");
            text = Regex.Replace(text, @"(?:\b[a-z]:|\\\\[\w.$-]+)[\\/][^""'\r\n<>|:*?]*", m => Regex.Match(m.Value, @"(pyrevitlib|site-packages)[\\/].*$") is var k && k.Success ? k.Value : "[path]", RegexOptions.IgnoreCase);
            var model = Text(r, "docname");
            text = Out(text, model, "[model]");
            text = Out(text, Path.GetFileNameWithoutExtension(string.Concat(model.Split(Path.GetInvalidFileNameChars()))), "[model]");
            text = Regex.Replace(text, @"[\w.+-]+@[\w-]+\.[\w.-]+", "[email]");
            foreach (var who in new[] { Text(r, "username"), Text(r, "host_user"), Text(r, "host_user").Split('\\').Last(), Environment.UserName, Environment.MachineName }) text = Out(text, who, "[name]");
            return text;
        }

        /// <summary>The line that says what went wrong, and enough above it to find the place.</summary>
        private static (string What, string Text) Shorten(string text, int code)
        {
            var lines = text.Split('\n').Select(l => l.TrimEnd()).ToList();
            while (lines.Count > 0 && lines[0] == "") lines.RemoveAt(0);
            // Python: the first line after "Traceback" that is not indented. pyRevit adds its own trace below that.
            var from = lines.FindLastIndex(l => l.StartsWith("Traceback (most recent"));
            var at = from < 0 ? 0 : lines.FindIndex(from + 1, l => l != "" && l[0] != ' ' && l[0] != '\t');
            if (lines.Count == 0 || at < 0) return ($"pyRevit could not run it (code {code}).", "");
            var kept = string.Join("\n", from < 0 ? lines.Take(15) : lines.Take(at + 1));
            string Cut(string s, int most) => s.Length <= most ? s : s.Substring(s.Length - most);
            return (lines[at].Length > 300 ? lines[at].Substring(0, 300) : lines[at], from < 0 ? kept.Substring(0, Math.Min(kept.Length, 3000)) : Cut(kept, 3000));
        }

        private static List<(DateTime At, int Rev)> Installs(Json state) =>
            state.TryGetValue("installs", out var v) && v is object[] list ? list.OfType<Json>().Select(i => (DateTime.Parse(Text(i, "at"), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind), Number(i, "rev"))).ToList() : new List<(DateTime, int)>();

        private static void SaveState(Json state) => File.WriteAllText(StateFile, json.Serialize(state));

        private static void NoteInstall(int rev)
        {
            var state = State();
            var installs = Installs(state);
            installs.Add((DateTime.UtcNow, rev));
            state["rev"] = rev;
            state["installs"] = installs.Skip(Math.Max(0, installs.Count - 20)).Select(i => new Json { ["at"] = i.At.ToString("o"), ["rev"] = i.Rev }).ToArray();
            SaveState(state);
        }
    }
}
