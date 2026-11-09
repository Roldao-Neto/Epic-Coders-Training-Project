using System.Net;
using System.Text;

using backend.Services;

using Microsoft.AspNetCore.Authentication;

namespace EpicCoders.Tests.Services;

public class GitHubUserClientTests
{
    [Fact]
    public async Task UserEmail_SkipsEmailsEndpoint()
    {
        var handler = new FakeGitHubHandler
        {
            ["/user"] = """{"id": 1, "login": "octocat", "name": "The Octocat", "email": "octocat@example.com"}"""
        };

        var user = await CreateClient(handler).GetUserAsync("token");

        Assert.Equal(1, user.Id);
        Assert.Equal("octocat", user.Username);
        Assert.Equal("The Octocat", user.Name);
        Assert.Equal("octocat@example.com", user.Email);
        Assert.Equal("Bearer token", Assert.Single(handler.AuthorizationHeaders));
        Assert.DoesNotContain("/user/emails", handler.Paths);
    }

    [Fact]
    public async Task MissingEmail_FallsBackToPrimaryVerifiedAddress()
    {
        var handler = new FakeGitHubHandler
        {
            ["/user"] = """{"id": 7, "login": "octocat", "name": null}""",
            ["/user/emails"] = """
                [
                  {"email": "secondary@example.com", "primary": false, "verified": true},
                  {"email": "octocat@example.com", "primary": true, "verified": true}
                ]
                """
        };

        var user = await CreateClient(handler).GetUserAsync("token");

        Assert.Equal("octocat@example.com", user.Email);
        Assert.Null(user.Name);
        Assert.Contains("/user/emails", handler.Paths);
    }

    [Fact]
    public async Task MissingUsername_IsRejected()
    {
        var handler = new FakeGitHubHandler { ["/user"] = """{"id": 7}""" };

        var exception = await Assert.ThrowsAsync<AuthenticationFailureException>(
            () => CreateClient(handler).GetUserAsync("token"));

        Assert.Equal("GitHub returned no username.", exception.Message);
    }

    [Fact]
    public async Task NoVerifiedEmail_IsRejected()
    {
        var handler = new FakeGitHubHandler
        {
            ["/user"] = """{"id": 7, "login": "octocat"}""",
            ["/user/emails"] = """[{"email": "octocat@example.com", "primary": true, "verified": false}]"""
        };

        var exception = await Assert.ThrowsAsync<AuthenticationFailureException>(
            () => CreateClient(handler).GetUserAsync("token"));

        Assert.Equal("GitHub returned no verified email.", exception.Message);
    }

    private static GitHubUserClient CreateClient(FakeGitHubHandler handler) =>
        new(new HttpClient(handler) { BaseAddress = new Uri("https://api.github.com/") });

    private sealed class FakeGitHubHandler : HttpMessageHandler
    {
        private readonly Dictionary<string, string> _responses = new();

        public List<string> Paths { get; } = [];

        public List<string> AuthorizationHeaders { get; } = [];

        public string this[string path]
        {
            set => _responses[path] = value;
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Paths.Add(request.RequestUri!.AbsolutePath);
            AuthorizationHeaders.Add(request.Headers.Authorization?.ToString() ?? string.Empty);

            var body = _responses.GetValueOrDefault(request.RequestUri.AbsolutePath, "{}");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json")
            });
        }
    }
}
