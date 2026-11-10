using System.Net;
using System.Text;

using backend.Configuration;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Controllers;

internal static class AuthTestFactory
{
    public static WebApplicationFactory<Program> Create(Action<IServiceCollection>? configureServices = null)
    {
        var githubUser = new FakeHandler
        {
            ["/user"] = """{"id": 7, "login": "octocat", "name": "The Octocat", "email": "octocat@example.com"}"""
        };
        var githubToken = new FakeHandler
        {
            ["/login/oauth/access_token"] = """{"access_token": "test-token", "token_type": "bearer"}"""
        };

        return new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseSetting("GitHub:ClientId", "test-client-id");
                builder.UseSetting("GitHub:ClientSecret", "test-client-secret");
                builder.ConfigureTestServices(services =>
                {
                    var databaseName = Guid.NewGuid().ToString();

                    services.RemoveAll<DbContextOptions<AppDbContext>>();
                    services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
                    services.RemoveAll<AppDbContext>();
                    services.AddDbContext<AppDbContext>(options => options.UseInMemoryDatabase(databaseName));

                    services.RemoveAll<GitHubUserClient>();
                    services.AddSingleton(new GitHubUserClient(new HttpClient(githubUser)
                    {
                        BaseAddress = new Uri("https://api.github.com/")
                    }));

                    services.PostConfigure<OAuthOptions>(GitHubOptions.Scheme, options =>
                        options.Backchannel = new HttpClient(githubToken));

                    configureServices?.Invoke(services);
                });
            });
    }

    public static HttpClient CreateClient(WebApplicationFactory<Program> factory) =>
        factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = true
        });

    public static async Task<IEnumerable<string>> CompleteLoginAsync(HttpClient client)
    {
        var login = await client.GetAsync("/api/auth/login");
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var callback = await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);

        return callback.Headers.GetValues("Set-Cookie");
    }

    public static async Task<HttpClient> CreateAdminClientAsync(WebApplicationFactory<Program> factory)
    {
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Admins.Add(new Admin { Username = "octocat", Email = "octocat@example.com", CreationDate = DateTime.UtcNow });
            await db.SaveChangesAsync();
        }

        var client = CreateClient(factory);
        await CompleteLoginAsync(client);
        return client;
    }

    private sealed class FakeHandler : HttpMessageHandler
    {
        private readonly Dictionary<string, string> _responses = new();

        public string this[string path]
        {
            set => _responses[path] = value;
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = _responses.GetValueOrDefault(request.RequestUri!.AbsolutePath, "{}");
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json")
            });
        }
    }
}
