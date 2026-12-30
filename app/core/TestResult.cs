using System.Text.Json;

namespace AecToolbar.Core;

/// <summary>What happened when pyRevit ran a script and undid its changes.</summary>
/// <param name="State">passed, failed, window (it needs a person), undo (Revit could not undo everything), session (someone must click Start in Revit), closed or unknown.</param>
public sealed record TestResult(string State, string Text, string Document, int Added, int Modified, int Deleted, string Output, string[] Notes, DateTime When)
{
    /// <summary>Whether it says something about the script, rather than about whether Revit was ready.</summary>
    public bool Counts => State is "passed" or "failed" or "window" or "undo";

    private static TestResult Only(string state, string text) => new(state, text, "", 0, 0, 0, "", [], DateTime.UtcNow);

    /// <summary>Reads the answer from pyRevit's own tool.</summary>
    public static TestResult Read(string output, string errors)
    {
        JsonElement r;
        try { r = JsonDocument.Parse(output[Math.Max(0, output.IndexOf('{'))..]).RootElement; }
        catch (JsonException)
        {
            var why = string.Join(' ', errors.Split('\n').Select(l => l.Trim()).Where(l => l != "" && !l.StartsWith("Run with"))).Replace("Error: ", "");
            var cut = why.IndexOf(" (request req-", StringComparison.Ordinal);
            if (cut > 0) why = why[..cut];
            if (why.Contains("No running Revit")) return Only("closed", "");
            if (why.Contains("agent session", StringComparison.OrdinalIgnoreCase)) return Only("session", why);
            return Only("unknown", why == "" ? "pyRevit did not say why." : why);
        }
        string S(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString()! : v.ValueKind == JsonValueKind.Null ? "" : v.ToString() : "";
        int N(string name) => r.TryGetProperty("changes", out var c) && c.ValueKind == JsonValueKind.Object && c.TryGetProperty(name, out var v) && v.TryGetInt32(out var n) ? n : 0;
        List<string> notes = [];
        void Each(string list, string words)
        {
            if (!r.TryGetProperty(list, out var all) || all.ValueKind != JsonValueKind.Array) return;
            foreach (var x in all.EnumerateArray())
                notes.Add(words + (x.ValueKind == JsonValueKind.String ? x.GetString() : new[] { "message", "description", "text", "operation", "title", "dialog_id" }.Select(k => S(x, k)).FirstOrDefault(v => v != "") ?? x.ToString()));
        }
        Each("dialogs", "Message shown: ");
        Each("failures", "Revit said: ");
        Each("blocked", "Stopped during the test: ");
        Each("exports", "Wrote a file: ");
        var error = r.TryGetProperty("error", out var e) ? e : default;
        var (type, message, trace) = (S(error, "type"), S(error, "message"), S(error, "traceback"));
        var state = S(r, "decision") == "rollback_incomplete" ? "undo" : S(r, "status") == "ok" ? "passed" : type.EndsWith("AgentGuardError", StringComparison.Ordinal) ? "window" : "failed";
        var text = state switch
        {
            "undo" => S(r, "rollback_failure"),
            "failed" => string.Join("\n", new[] { trace.Trim(), trace.Contains(message) ? "" : $"{type}: {message}" }.Where(t => t != "")) is { Length: > 0 } t ? t : "Revit did not accept the changes.",
            _ => "",
        };
        return new(state, text, S(r, "document"), N("added_count"), N("modified_count"), N("deleted_count"), S(r, "output").Trim(), [.. notes.Distinct().Take(20)], DateTime.UtcNow);
    }
}
