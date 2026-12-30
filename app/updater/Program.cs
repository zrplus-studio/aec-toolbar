using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using Json = System.Collections.Generic.Dictionary<string, object>;

namespace AecToolbar.Updater
{
    /// <summary>
    /// Runs at Windows sign-in. Copies the office's current toolbar to this PC, tells pyRevit where it is,
    /// and writes one status file. It never closes Revit and has no window.
    /// </summary>
    internal static partial class Program
    {
        private const string Needed = "7.2";
        private static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 10_000_000 };
        private static readonly List<string> log = new List<string>();
        private static string home;

        private static int Main(string[] args)
        {
            if (args.Length == 0) return 2;
            var office = args[0];
            var wait = !args.Contains("--once");
            home = Environment.GetEnvironmentVariable("AEC_TOOLBAR_HOME") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AEC Toolbar");
            using (var one = new Mutex(false, @"Local\AecToolbarUpdater"))
            {
                try { if (!one.WaitOne(0)) return 0; } catch (AbandonedMutexException) { }
                Directory.CreateDirectory(home);
                var file = Path.Combine(office, "current.json");
                // Networks and VPNs are often slow to connect at sign-in, so keep trying for ten minutes.
                for (var n = 0; wait && n < 20 && !File.Exists(file); n++) Thread.Sleep(30_000);

                Json current = null;
                string error = null;
                try
                {
                    if (!File.Exists(file)) throw new Problem("The office folder could not be reached.");
                    current = Read(file);
                    Run(office, current);
                }
                catch (Problem e) { error = e.Message; }
                catch (Exception e) { error = "The update failed. " + e.Message; }
                if (error != null) log.Add("PROBLEM: " + error);
                // Kept apart from the update, so a fault here never looks like a failed update.
                try { var p = PyRevit(); if (current != null && p != null && !Older(p.Version, Needed)) ShareErrors(office, current, p); }
                catch (Exception e) { log.Add("PROBLEM: Button errors could not be shared. " + e.Message); }
                try { if (current != null) ShareModels(office); }
                catch (Exception e) { log.Add("PROBLEM: Model health could not be shared. " + e.Message); }
                WriteLog();
                if (current != null && Is(current, "report")) Report(office, error);
                return error == null ? 0 : 1;
            }
        }

        private sealed class Problem : Exception { public Problem(string text) : base(text) { } }

        private static Json Read(string file) => (Json)json.DeserializeObject(File.ReadAllText(file));
        private static string Text(Json j, string key) => j != null && j.TryGetValue(key, out var v) ? v as string ?? "" : "";
        private static int Number(Json j, string key) => j != null && j.TryGetValue(key, out var v) && v is int n ? n : 0;
        private static bool Is(Json j, string key) => j != null && j.TryGetValue(key, out var v) && v is bool b && b;
        private static Json Part(Json j, string key) => j != null && j.TryGetValue(key, out var v) ? v as Json : null;
        private static bool InTestGroup(Json current) => current.TryGetValue("testPcs", out var v) && v is object[] list && list.OfType<string>().Contains(Environment.MachineName, StringComparer.OrdinalIgnoreCase);

        private static string StateFile => Path.Combine(home, "installed.json");
        private static Json State() { try { return File.Exists(StateFile) ? Read(StateFile) : new Json(); } catch (Exception) { return new Json(); } }

        private static void Run(string office, Json current)
        {
            var tester = InTestGroup(current);
            var pyrevit = PyRevit();
            var approved = Part(current, "pyrevit");
            if (approved != null && (tester || Text(approved, "audience") == "everyone") && pyrevit != null && Older(pyrevit.Version, Text(approved, "version")))
            {
                UpdatePyRevit(office, approved, pyrevit);
                pyrevit = PyRevit();
            }
            if (pyrevit == null) throw new Problem("pyRevit is not installed.");
            if (Older(pyrevit.Version, Needed)) { log.Add($"Skipped. The toolbar needs pyRevit {Needed} and this PC has {pyrevit.Version}."); return; }

            var release = Part(current, "everyone");
            var test = tester ? Part(current, "test") : null;
            if (Number(test, "rev") > Number(release, "rev")) release = test;
            if (release == null) { log.Add("Nothing has been published yet."); return; }

            int want = Number(release, "rev");
            var name = Text(current, "extension");
            if (!Regex.IsMatch(name, @"^[^\\/:*?""<>|]+\.extension$")) throw new Problem("The office folder names a toolbar this updater does not accept.");
            var toolbars = Path.Combine(home, "toolbars");
            var target = Path.Combine(toolbars, name);
            if (Number(State(), "rev") == want && Directory.Exists(target)) log.Add($"Checked for updates. Revision {want} is already installed.");
            else if (RevitIsOpen()) { log.Add($"Revit is open, so revision {want} waits for the next sign-in."); return; }
            else Install(office, release, want, toolbars, target);
            TellPyRevit(pyrevit, toolbars);
        }

        private static void Install(string office, Json release, int rev, string toolbars, string target)
        {
            Directory.CreateDirectory(toolbars);
            var work = Path.Combine(home, "incoming");
            if (Directory.Exists(work)) Directory.Delete(work, true);
            Directory.CreateDirectory(work);
            var zip = Path.Combine(work, "toolbar.zip");
            File.Copy(Path.Combine(office, "releases", Path.GetFileName(Text(release, "file"))), zip);
            if (Hash(zip) != Text(release, "sha256").ToLowerInvariant()) throw new Problem($"Revision {rev} did not arrive complete. The old one stays in place.");
            var fresh = Path.Combine(work, "new");
            Unzip(zip, fresh);

            // Swap whole folders, so Revit never sees half a toolbar.
            var old = Path.Combine(work, "old");
            // A PC can hold only the office's own toolbar here, so an earlier name goes too.
            foreach (var other in Directory.GetDirectories(toolbars).Where(d => !d.Equals(target, StringComparison.OrdinalIgnoreCase))) Directory.Move(other, Path.Combine(work, "renamed " + Path.GetFileName(other)));
            var had = Directory.Exists(target);
            if (had) Directory.Move(target, old);
            try { Directory.Move(fresh, target); }
            catch { if (had) Directory.Move(old, target); throw; }
            NoteInstall(rev);
            log.Add($"Installed revision {rev}.");
            try { Directory.Delete(work, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }

        private static void Unzip(string zip, string to)
        {
            var root = Path.GetFullPath(to) + Path.DirectorySeparatorChar;
            Directory.CreateDirectory(to);
            using (var z = ZipFile.OpenRead(zip))
                foreach (var e in z.Entries)
                {
                    var file = Path.GetFullPath(Path.Combine(root, e.FullName));
                    if (!file.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new Problem("The published file is not safe to open.");
                    if (e.FullName.EndsWith("/")) { Directory.CreateDirectory(file); continue; }
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    e.ExtractToFile(file);
                }
        }

        private static string Hash(string file)
        {
            using (var s = File.OpenRead(file)) using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(s)).Replace("-", "").ToLowerInvariant();
        }

        private static bool RevitIsOpen()
        {
            var session = Process.GetCurrentProcess().SessionId;
            return Process.GetProcessesByName("Revit").Any(p => p.SessionId == session);
        }

        private sealed class Copy { public string Version; public string Folder; public bool AllUsers; }

        /// <summary>The pyRevit that Revit loads, found from Revit's own add-in files. The newest one if there are several.</summary>
        private static Copy PyRevit()
        {
            var fake = Environment.GetEnvironmentVariable("AEC_TOOLBAR_PYREVIT");
            if (fake != null) return fake == "none" ? null : new Copy { Version = fake, Folder = home };
            var found = new List<Copy>();
            foreach (var (root, all) in new[] { (Environment.SpecialFolder.CommonApplicationData, true), (Environment.SpecialFolder.ApplicationData, false) })
            {
                var addins = Path.Combine(Environment.GetFolderPath(root), @"Autodesk\Revit\Addins");
                if (!Directory.Exists(addins)) continue;
                foreach (var f in Directory.GetDirectories(addins).Select(d => Path.Combine(d, "pyRevit.addin")).Where(File.Exists))
                {
                    var dll = Regex.Match(File.ReadAllText(f), "<Assembly>(.*?)</Assembly>").Groups[1].Value;
                    for (var d = dll == "" ? null : Path.GetDirectoryName(dll); d != null; d = Path.GetDirectoryName(d))
                    {
                        var v = Path.Combine(d, @"pyrevitlib\pyrevit\version");
                        if (File.Exists(v)) { found.Add(new Copy { Version = File.ReadAllText(v).Trim(), Folder = d, AllUsers = all }); break; }
                    }
                }
            }
            return found.OrderByDescending(c => Parts(c.Version)[0] * 1000 + Parts(c.Version)[1]).FirstOrDefault();
        }

        private static int[] Parts(string version) => Regex.Matches(version + ".0.0.0", @"\d+").Cast<Match>().Take(3).Select(m => int.Parse(m.Value)).ToArray();
        private static bool Older(string a, string b)
        {
            int[] x = Parts(a), y = Parts(b);
            for (var i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] < y[i];
            return false;
        }

        /// <summary>Adds our folder to pyRevit's list with pyRevit's own tool, once.</summary>
        private static void TellPyRevit(Copy pyrevit, string toolbars)
        {
            if (File.Exists(ConfigFile) && File.ReadAllText(ConfigFile).IndexOf(json.Serialize(toolbars).Trim('"'), StringComparison.OrdinalIgnoreCase) >= 0) return;
            var tool = Environment.GetEnvironmentVariable("AEC_TOOLBAR_CLI") ?? Path.Combine(pyrevit.Folder, @"bin\pyrevit.exe");
            if (!File.Exists(tool)) throw new Problem("pyRevit's own command-line tool is missing, so pyRevit could not be told where the toolbar is.");
            if (Start(tool, $"extensions paths add \"{toolbars}\"", 60) != 0) throw new Problem("pyRevit did not accept the toolbar folder.");
            log.Add("Told pyRevit where the toolbar is.");
        }

        private static int Start(string file, string arguments, int seconds)
        {
            using (var p = Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = false, CreateNoWindow = true }))
                return p.WaitForExit(seconds * 1000) ? p.ExitCode : -1;
        }

        private static void UpdatePyRevit(string office, Json approved, Copy now)
        {
            var version = Text(approved, "version");
            if (now.AllUsers) { log.Add($"pyRevit {version} is approved, but this PC has it installed for all users. IT needs to update it."); return; }
            if (RevitIsOpen()) { log.Add($"Revit is open, so pyRevit {version} waits for the next sign-in."); return; }
            var setup = Path.Combine(home, "pyrevit-setup.exe");
            File.Copy(Path.Combine(office, "pyrevit", Path.GetFileName(Text(approved, "file"))), setup, true);
            try
            {
                if (Hash(setup) != Text(approved, "sha256").ToLowerInvariant()) throw new Problem($"The pyRevit {version} installer did not arrive complete.");
                if (!Signed(setup, out var by) || by != Text(approved, "signer")) throw new Problem($"The pyRevit {version} installer is not signed by the expected publisher, so it was not run.");
                if (Start(setup, "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /CURRENTUSER", 900) != 0) throw new Problem($"pyRevit {version} did not install.");
                log.Add($"Updated pyRevit to {version}.");
            }
            finally { File.Delete(setup); }
        }

        private static bool Signed(string file, out string by)
        {
            by = "";
            if (!Trust.Verify(file)) return false;
            using (var c = new X509Certificate2(X509Certificate.CreateFromSignedFile(file))) by = c.GetNameInfo(X509NameType.SimpleName, false);
            return true;
        }

        private static void WriteLog()
        {
            var file = Path.Combine(home, "updater.log");
            var kept = File.Exists(file) ? File.ReadAllLines(file).Reverse().Take(200).Reverse() : new string[0];
            File.WriteAllLines(file, kept.Concat(log.Select(l => $"{DateTime.Now:yyyy-MM-dd HH:mm}  {l}")));
        }

        private static void Report(string office, string error)
        {
            try
            {
                var years = new[] { Environment.SpecialFolder.ProgramFiles }.SelectMany(p => { var d = Path.Combine(Environment.GetFolderPath(p), "Autodesk"); return Directory.Exists(d) ? Directory.GetDirectories(d, "Revit 20??") : new string[0]; })
                    .Where(d => File.Exists(Path.Combine(d, "Revit.exe"))).Select(d => d.Substring(d.Length - 4)).OrderBy(y => y).ToArray();
                var p = PyRevit();
                var text = json.Serialize(new Json
                {
                    ["pc"] = Environment.MachineName, ["rev"] = Number(State(), "rev"), ["seen"] = DateTime.UtcNow.ToString("o"),
                    ["revit"] = years, ["pyrevit"] = p == null ? "" : p.Version, ["allUsers"] = p != null && p.AllUsers, ["error"] = error ?? "", ["log"] = log,
                });
                var file = Path.Combine(office, "status", Environment.MachineName + ".json");
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                File.WriteAllText(file, text, new UTF8Encoding(false));
            }
            catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { /* Status is a courtesy. The update itself worked. */ }
        }
    }

    /// <summary>Asks Windows whether a file's signature is genuine.</summary>
    internal static class Trust
    {
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct FileInfo { public int Size; public string Path; public IntPtr File; public IntPtr Subject; }
        [StructLayout(LayoutKind.Sequential)]
        private struct Data
        {
            public int Size; public IntPtr Policy, Sip; public int Ui, Revocation, Choice; public IntPtr File; public int Action;
            public IntPtr State, Url; public int Flags, Context; public IntPtr Settings;
        }
        [DllImport("wintrust.dll", CharSet = CharSet.Unicode)]
        private static extern int WinVerifyTrust(IntPtr window, [MarshalAs(UnmanagedType.LPStruct)] Guid action, ref Data data);

        public static bool Verify(string path)
        {
            var info = new FileInfo { Size = Marshal.SizeOf(typeof(FileInfo)), Path = path };
            var memory = Marshal.AllocHGlobal(info.Size);
            try
            {
                Marshal.StructureToPtr(info, memory, false);
                var data = new Data { Size = Marshal.SizeOf(typeof(Data)), Ui = 2, Revocation = 0, Choice = 1, File = memory, Action = 0, Flags = 0x1000 };
                return WinVerifyTrust(new IntPtr(-1), new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE"), ref data) == 0;
            }
            finally { Marshal.DestroyStructure(memory, typeof(FileInfo)); Marshal.FreeHGlobal(memory); }
        }
    }
}
