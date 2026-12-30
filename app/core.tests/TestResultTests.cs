using AecToolbar.Core;
using Xunit;

using TestResult = AecToolbar.Core.TestResult;

namespace Core.Tests;

/// <summary>Answers in the shape pyRevit 7.2's own source writes them.</summary>
public sealed class TestResultTests
{
    [Theory]
    [InlineData("""{"status":"ok","decision":"rolled_back","document":"House","changes":{"added_count":2,"modified_count":1,"deleted_count":0},"output":"hi\n","dialogs":[{"dialog_id":"x","message":"Done","dismissed":true}],"failures":[],"blocked":[],"error":null}""", "passed", "")]
    [InlineData("""{"status":"ok","decision":"no_changes","changes":null,"error":null}""", "passed", "")]
    [InlineData("""{"status":"error","decision":"rolled_back","error":{"type":"ZeroDivisionError","message":"by zero","traceback":"line 3\nZeroDivisionError: by zero"}}""", "failed", "line 3\nZeroDivisionError: by zero")]
    [InlineData("""{"status":"error","decision":"rolled_back","error":{"type":"SystemExit","message":"no","traceback":""}}""", "failed", "SystemExit: no")]
    [InlineData("""{"status":"error","decision":"rolled_back","error":{"type":"AgentGuardError","message":"forms","traceback":"x"}}""", "window", "")]
    [InlineData("""{"status":"error","decision":"rollback_incomplete","rollback_failure":"Stuck.","error":null}""", "undo", "Stuck.")]
    public void Reads_an_answer(string output, string state, string text)
    {
        var r = TestResult.Read(output, "");
        Assert.Equal((state, text, true), (r.State, r.Text, r.Counts));
        if (r.Document != "") Assert.Equal((2, 1, 0, "hi", "Message shown: Done"), (r.Added, r.Modified, r.Deleted, r.Output, Assert.Single(r.Notes)));
    }

    [Theory]
    [InlineData("Error: No running Revit with the pyRevit agent host was found. Start Revit.\nRun with \"--debug\" option to see debug messages", "closed", "")]
    [InlineData("Error: There is no agent session. Ask the user. (request req-0123456789ab)", "session", "There is no agent session. Ask the user.")]
    [InlineData("Error: Could not connect to Revit 2026.", "unknown", "Could not connect to Revit 2026.")]
    [InlineData("", "unknown", "pyRevit did not say why.")]
    public void Reads_why_it_did_not_run(string errors, string state, string text)
    {
        var r = TestResult.Read("", errors);
        Assert.Equal((state, text, false), (r.State, r.Text, r.Counts));
    }
}
