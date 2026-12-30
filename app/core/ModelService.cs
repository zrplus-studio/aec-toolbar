using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace AecToolbar.Core;

/// <summary>A place that runs AI models and answers in the format OpenAI made common, on this PC or online.</summary>
/// <param name="Address">Where it answers unless the person changes it. Empty means they must type it.</param>
/// <param name="Fixed">The address can't be changed.</param>
/// <param name="Start">What to do when it does not answer.</param>
public sealed partial record ModelService(string Id, string Name, string Address, bool Fixed, string Start)
{
    public static readonly ModelService[] All =
    [
        new("lmstudio", "LM Studio", "http://localhost:1234/v1", false, "Open LM Studio, go to Developer and start the server. If it shows a different address there, use that one."),
        new("unsloth", "Unsloth Studio", "http://localhost:8888/v1", false, "Open Unsloth Studio and load a model."),
        new("ollama", "Ollama", "http://localhost:11434/v1", false, "Start Ollama."),
        new("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", true, "Check your internet connection."),
        new("other", "Other service", "", false, "Check the address, and that the service is running."),
    ];

    public sealed record Reply(string? Script, string Words);
    private sealed record Message(string Role, string Content);

    // A redirect could carry the key to another address. Models on a slow PC can take many minutes.
    private static readonly HttpClient web = new(new SocketsHttpHandler { AllowAutoRedirect = false, ConnectTimeout = TimeSpan.FromSeconds(15) }) { Timeout = TimeSpan.FromMinutes(30) };

    /// <summary>The address in one form, or a refusal in plain words. Unencrypted addresses are only for this PC and the office network.</summary>
    public static string CheckAddress(string typed)
    {
        var t = typed.Trim().TrimEnd('/');
        if (t == "") throw new RefusedException("Type the service's address first.");
        if (!t.Contains("://")) t = "http://" + t;
        if (!Uri.TryCreate(t, UriKind.Absolute, out var u) || u.Scheme is not ("http" or "https") || u.UserInfo != "" || u.Query != "" || u.Fragment != "")
            throw new RefusedException("That address does not look right. It should be like http://localhost:1234/v1.");
        if (u.Scheme == "http" && !IsNear(u)) throw new RefusedException("An online service must have an address that starts with https, so nobody can read your script or key on the way.");
        return t;
    }

    public static bool IsThisPc(string address) => Uri.TryCreate(address, UriKind.Absolute, out var u) && u.IsLoopback;

    private static bool IsNear(Uri u)
    {
        if (u.IsLoopback || (u.HostNameType == UriHostNameType.Dns && (!u.Host.Contains('.') || u.Host.EndsWith(".local", StringComparison.OrdinalIgnoreCase)))) return true;
        if (!IPAddress.TryParse(u.Host.Trim('[', ']'), out var ip)) return false;
        if (ip.AddressFamily == AddressFamily.InterNetworkV6) return ip.IsIPv6LinkLocal || ip.IsIPv6UniqueLocal;
        var b = ip.GetAddressBytes();
        return b[0] == 10 || (b[0] == 172 && b[1] is >= 16 and < 32) || (b[0] == 192 && b[1] == 168);
    }

    public async Task<List<string>> Models(string address, string? key, CancellationToken stop)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(stop);
        limit.CancelAfter(TimeSpan.FromSeconds(30));
        var answer = await Send(HttpMethod.Get, address + "/models", key, null, limit.Token);
        if (answer.ValueKind != JsonValueKind.Object || !answer.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) throw new RefusedException($"{Name} did not send a list of models. Check the address. It usually ends in /v1.");
        // Embedding models can't write.
        return [.. data.EnumerateArray().Select(m => m.ValueKind == JsonValueKind.Object && m.TryGetProperty("id", out var id) ? id.ToString() : "").Where(id => id != "" && !id.Contains("embed", StringComparison.OrdinalIgnoreCase)).Distinct().Order(StringComparer.OrdinalIgnoreCase)];
    }

    public async Task<Reply> Ask(string address, string? key, string model, string rules, string request, bool wantsScript, CancellationToken stop)
    {
        var answer = await Send(HttpMethod.Post, address + "/chat/completions", key, new { model, stream = false, messages = new[] { new Message("system", rules), new Message("user", request) } }, stop);
        if (answer.ValueKind != JsonValueKind.Object || !answer.TryGetProperty("choices", out var choices) || choices.ValueKind != JsonValueKind.Array || choices.GetArrayLength() == 0) throw new RefusedException($"{Name} answered, but not in a way this app understands.{Because(answer)}");
        var first = choices[0];
        var why = first.TryGetProperty("finish_reason", out var f) ? f.ToString() : "";
        var text = first.TryGetProperty("message", out var m) && m.ValueKind == JsonValueKind.Object && m.TryGetProperty("content", out var c) && c.ValueKind == JsonValueKind.String ? c.GetString()! : "";
        if (why == "length") throw new RefusedException("The answer was cut short, so it was not used. Give the model a longer context in its own settings, or choose another model.");
        if (why == "content_filter") throw new RefusedException($"{Name} refused to answer this request.");
        if (why == "error") throw new RefusedException($"{Name} stopped with an error.{Because(first)}");
        return Read(text, wantsScript);
    }

    /// <summary>Splits an answer into the script and the words around it.</summary>
    public static Reply Read(string text, bool wantsScript)
    {
        text = Thinking().Replace(text, "").Trim();
        if (text == "") throw new RefusedException("The model sent an empty answer. Try again, or choose another model.");
        if (!wantsScript) return new(null, text);
        // Small examples can come before or after the script, so the longest block is the script.
        var block = Blocks().Matches(text).MaxBy(b => b.Groups["code"].Length);
        if (block is null || block.Groups["code"].Value.Trim() == "") return new(null, text);
        return new(block.Groups["code"].Value.TrimEnd() + "\n", (text[..block.Index].Trim() + "\n\n" + text[(block.Index + block.Length)..].Trim()).Trim());
    }

    [GeneratedRegex(@"^\s*<think>.*?</think>", RegexOptions.Singleline | RegexOptions.IgnoreCase)]
    private static partial Regex Thinking();
    [GeneratedRegex(@"^(?<f>`{3,}|~{3,})[^\r\n]*\r?\n(?<code>.*?)^\k<f>[ \t]*\r?$", RegexOptions.Singleline | RegexOptions.Multiline)]
    private static partial Regex Blocks();

    [GeneratedRegex(@"context[ _]?(length|size|window|the overflows)|maximum context|too many tokens|exceeds? .{0,40}context", RegexOptions.IgnoreCase)]
    private static partial Regex NoRoom();

    private async Task<JsonElement> Send(HttpMethod method, string url, string? key, object? body, CancellationToken stop)
    {
        using var ask = new HttpRequestMessage(method, url);
        if (!string.IsNullOrEmpty(key)) ask.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        if (body is not null)
        {
            ask.Content = JsonContent.Create(body, options: JsonSerializerOptions.Web);
            // Some small servers can't read a body sent in pieces.
            await ask.Content.LoadIntoBufferAsync(stop);
        }
        try
        {
            using var got = await web.SendAsync(ask, stop);
            var text = await got.Content.ReadAsStringAsync(stop);
            JsonElement answer = default;
            try { answer = JsonDocument.Parse(text).RootElement; } catch (JsonException) { }
            if (got.IsSuccessStatusCode) return answer;
            if ((int)got.StatusCode is 400 or 413 or 500 && NoRoom().IsMatch(text)) throw new NoRoomException($"This is too long for how the model is set up. Give it a longer context in {Name}, or choose another model.{Because(answer)}");
            throw new RefusedException((int)got.StatusCode switch
            {
                401 or 403 => string.IsNullOrEmpty(key) ? $"{Name} needs a key. Add it in Settings." : $"{Name} did not accept your key. Check it in Settings.",
                402 => $"Your {Name} account has no credit left for this model.",
                404 => $"{Name} could not find that. Check the address and the model in Settings.{Because(answer)}",
                429 => $"{Name} is busy or you reached its limit. Wait a little, then try again.{Because(answer)}",
                _ => $"{Name} answered with an error ({(int)got.StatusCode}).{Because(answer)}",
            });
        }
        catch (HttpRequestException) { throw new RefusedException($"{Name} did not answer at {new Uri(url).GetLeftPart(UriPartial.Authority)}. {Start}"); }
        catch (OperationCanceledException) { throw new RefusedException(stop.IsCancellationRequested && method == HttpMethod.Post ? "Stopped." : $"{Name} took too long to answer. {Start}"); }
    }

    /// <summary>The service's own words for what went wrong, when it gave any.</summary>
    private static string Because(JsonElement answer)
    {
        if (answer.ValueKind != JsonValueKind.Object || !answer.TryGetProperty("error", out var e)) return "";
        var said = e.ValueKind == JsonValueKind.Object ? e.TryGetProperty("message", out var m) ? m.ToString() : "" : e.ToString();
        return said == "" ? "" : $" It said: {(said.Length > 300 ? said[..300] + "…" : said)}";
    }
}
