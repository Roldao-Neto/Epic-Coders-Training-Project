using System.Net;
using System.Security.Claims;
using System.Text;

using backend.Authorization;
using backend.Configuration;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Controllers;

public class AuthCallbackTests
{
    [Fact]
    public async Task Callback_ProvisionsAccountAndStartsSession()
    {
        using var factory = CreateFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = true
        });

        var login = await client.GetAsync("/api/auth/login");
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var callback = await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal("/", Assert.Single(callback.Headers.GetValues("Location")));

        var sessionCookie = Assert.Single(
            callback.Headers.GetValues("Set-Cookie"),
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
        Assert.Contains("httponly", sessionCookie, StringComparison.OrdinalIgnoreCase);

        using var scope = factory.Services.CreateScope();
        var account = Assert.Single(scope.ServiceProvider.GetRequiredService<AppDbContext>().Users);
        Assert.Equal("octocat", account.Username);
        Assert.Equal("octocat@example.com", account.Email);
    }

    [Fact]
    public async Task Callback_NewAccountGetsUserRole()
    {
        using var factory = CreateFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = true
        });

        var setCookies = await CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.User, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);
    }

    [Fact]
    public async Task Callback_AdminAccountGetsAdminRole()
    {
        using var factory = CreateFactory();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Admins.Add(new Admin
            {
                Username = "octocat",
                Email = "octocat@example.com",
                CreationDate = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false,
            HandleCookies = true
        });

        var setCookies = await CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.Admin, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);

        using var verificationScope = factory.Services.CreateScope();
        var account = Assert.Single(verificationScope.ServiceProvider.GetRequiredService<AppDbContext>().Set<Account>());
        Assert.IsType<Admin>(account);
    }

    private static async Task<IEnumerable<string>> CompleteLoginAsync(HttpClient client)
    {
        var login = await client.GetAsync("/api/auth/login");
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var callback = await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);

        return callback.Headers.GetValues("Set-Cookie");
    }

    private static async Task<ClaimsPrincipal> AuthenticateSessionAsync(
        WebApplicationFactory<Program> factory, IEnumerable<string> setCookies)
    {
        var sessionCookie = Assert.Single(
            setCookies,
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));

        using var scope = factory.Services.CreateScope();

        var httpContext = new DefaultHttpContext
        {
            RequestServices = scope.ServiceProvider
        };
        httpContext.Request.Headers.Cookie = sessionCookie[..sessionCookie.IndexOf(';')];

        var result = await httpContext.RequestServices
            .GetRequiredService<IAuthenticationService>()
            .AuthenticateAsync(httpContext, SessionOptions.Scheme);

        Assert.True(result.Succeeded);

        return result.Principal!;
    }

    private static WebApplicationFactory<Program> CreateFactory()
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
                });
            });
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
