using System.Net;
using System.Text;
using AecToolbar.Core;
using Xunit;

namespace Core.Tests;

public sealed class ModelServiceTests
{
    private static readonly ModelService service = ModelService.All.First(s => s.Id == "lmstudio");

    /// <summary>Answers one request, and gives back what was asked.</summary>
    private static async Task<(T? Result, string? Refused, string Asked, string? Key)> With<T>(int status, string answer, Func<string, Task<T>> use)
    {
        var free = new System.Net.Sockets.TcpListener(IPAddress.Loopback, 0);
        free.Start();
        var port = ((IPEndPoint)free.LocalEndpoint).Port;
        free.Stop();
        using var server = new HttpListener();
        server.Prefixes.Add($"http://localhost:{port}/");
        server.Start();
        var (asked, key) = ("", (string?)null);
        var serve = Task.Run(async () =>
        {
            var c = await server.GetContextAsync();
            key = c.Request.Headers["Authorization"];
            asked = c.Request.Url!.AbsolutePath + " " + await new StreamReader(c.Request.InputStream).ReadToEndAsync();
            c.Response.StatusCode = status;
            if (status == 302) c.Response.RedirectLocation = "http://localhost:1/elsewhere";
            var b = Encoding.UTF8.GetBytes(answer);
            await c.Response.OutputStream.WriteAsync(b);
            c.Response.Close();
        }, TestContext.Current.CancellationToken);
        try { var r = await use($"http://localhost:{port}/v1"); await serve; return (r, null, asked, key); }
        catch (RefusedException e) { await serve; return (default, e.Message, asked, key); }
    }
    private static Task<(ModelService.Reply? Result, string? Refused, string Asked, string? Key)> Ask(int status, string answer) =>
        With(status, answer, a => service.Ask(a, "k-1", "m", "rules", "request", true, CancellationToken.None));

    [Fact]
    public async Task Sends_the_request_and_reads_the_script()
    {
        var r = await Ask(200, """{"choices":[{"finish_reason":"stop","message":{"content":"<think>hm ```x```</think>Here:\n```python\nprint('é')\n```\nIt prints."}}]}""");
        Assert.Equal("print('é')\n", r.Result!.Script);
        Assert.Equal("Here:\n\nIt prints.", r.Result.Words);
        Assert.StartsWith("/v1/chat/completions {\"model\":\"m\",\"stream\":false", r.Asked);
        Assert.Equal("Bearer k-1", r.Key);
    }

    [Theory]
    [InlineData(200, """{"choices":[{"finish_reason":"length","message":{"content":"```\nhalf\n```"}}]}""", "cut short")]
    [InlineData(200, """{"choices":[{"finish_reason":"stop","message":{"content":""}}]}""", "empty answer")]
    [InlineData(200, """{"error":{"message":"no model loaded"}}""", "no model loaded")]
    [InlineData(200, "<html>", "not in a way")]
    [InlineData(400, """{"error":"too long"}""", "too long")]
    [InlineData(401, "", "did not accept your key")]
    [InlineData(402, "{}", "no credit")]
    [InlineData(302, "", "error (302)")]
    public async Task Says_what_went_wrong(int status, string answer, string expected) => Assert.Contains(expected, (await Ask(status, answer)).Refused);

    [Fact]
    public async Task Lists_models_that_can_write()
    {
        var r = await With(200, """{"data":[{"id":"b"},{"id":"text-embedding-x"},{"id":"a"}]}""", a => service.Models(a, null, CancellationToken.None));
        Assert.Equal(["a", "b"], r.Result!);
        Assert.Null(r.Key);
    }

    [Fact]
    public async Task Says_when_nothing_is_running() =>
        Assert.Contains("start the server", (await Assert.ThrowsAsync<RefusedException>(() => service.Models("http://localhost:1/v1", null, CancellationToken.None))).Message);

    [Fact]
    public void Finds_the_script_among_other_text()
    {
        Assert.Equal("a = 1\nb = 2\n", ModelService.Read("```\nx\n```\nthen\n````py\na = 1\nb = 2\n````", true).Script);
        Assert.Equal("'''\n```\n'''\n", ModelService.Read("````python\n'''\n```\n'''\n````", true).Script);
        Assert.Null(ModelService.Read("I can't do that.", true).Script);
        Assert.Equal("```\nx\n```", ModelService.Read("```\nx\n```", false).Words);
    }

    [Theory]
    [InlineData(" localhost:1234/v1/ ", "http://localhost:1234/v1")]
    [InlineData("http://192.168.1.5:1234/v1", "http://192.168.1.5:1234/v1")]
    [InlineData("http://BIM-PC:1234/v1", "http://BIM-PC:1234/v1")]
    [InlineData("https://openrouter.ai/api/v1", "https://openrouter.ai/api/v1")]
    public void Accepts_good_addresses(string typed, string kept) => Assert.Equal(kept, ModelService.CheckAddress(typed));

    [Theory]
    [InlineData("")]
    [InlineData("http://example.com/v1")]
    [InlineData("http://8.8.8.8/v1")]
    [InlineData("ftp://localhost/v1")]
    [InlineData("http://me:secret@localhost/v1")]
    public void Refuses_unsafe_addresses(string typed) => Assert.Throws<RefusedException>(() => ModelService.CheckAddress(typed));

    [Theory]
    [InlineData(400, """{"error":"Trying to keep the first 5000 tokens when context the overflows."}""", true)]
    [InlineData(400, """{"error":{"message":"This endpoint's maximum context length is 8192 tokens."}}""", true)]
    [InlineData(400, """{"error":"Bad model name"}""", false)]
    public async Task Knows_when_the_request_is_too_long(int status, string answer, bool tooLong)
    {
        var said = (await Ask(status, answer)).Refused!;
        Assert.Equal(tooLong, said.StartsWith("This is too long"));
    }
}
