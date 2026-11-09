using System.Net.Http.Headers;
using System.Text.Json;

using Microsoft.AspNetCore.Authentication;

namespace backend.Services;

public sealed record GitHubUser(long Id, string Username, string? Name, string Email);

public class GitHubUserClient(HttpClient http)
{
    public async Task<GitHubUser> GetUserAsync(string accessToken, CancellationToken cancellationToken = default)
    {
        using var user = await GetAsync("user", accessToken, cancellationToken);
        var root = user.RootElement;

        if (!root.TryGetProperty("login", out var login) || login.ValueKind != JsonValueKind.String)
            throw new AuthenticationFailureException("GitHub returned no username.");

        if (!root.TryGetProperty("id", out var id) || id.ValueKind != JsonValueKind.Number)
            throw new AuthenticationFailureException("GitHub returned no id.");

        var email = ReadEmail(root) ?? await FindPrimaryVerifiedEmailAsync(accessToken, cancellationToken)
            ?? throw new AuthenticationFailureException("GitHub returned no verified email.");

        return new GitHubUser(id.GetInt64(), login.GetString()!, ReadName(root), email);
    }

    private async Task<JsonDocument> GetAsync(string path, string accessToken, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

        using var response = await http.SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();

        return JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
    }

    private async Task<string?> FindPrimaryVerifiedEmailAsync(string accessToken, CancellationToken cancellationToken)
    {
        using var emails = await GetAsync("user/emails", accessToken, cancellationToken);

        return emails.RootElement.EnumerateArray()
            .Where(entry => entry.GetProperty("primary").GetBoolean() && entry.GetProperty("verified").GetBoolean())
            .Select(entry => entry.GetProperty("email").GetString())
            .FirstOrDefault(email => !string.IsNullOrEmpty(email));
    }

    private static string? ReadEmail(JsonElement user) =>
        user.TryGetProperty("email", out var email) && email.ValueKind == JsonValueKind.String
            ? email.GetString()
            : null;

    private static string? ReadName(JsonElement user) =>
        user.TryGetProperty("name", out var name) && name.ValueKind == JsonValueKind.String
            ? name.GetString()
            : null;
}
