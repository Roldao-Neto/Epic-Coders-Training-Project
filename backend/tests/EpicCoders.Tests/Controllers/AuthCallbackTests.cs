using System.Net;
using System.Security.Claims;

using backend.Authorization;
using backend.Configuration;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EpicCoders.Tests.Controllers;

public class AuthCallbackTests
{
    [Fact]
    public async Task Callback_ProvisionsAccountAndStartsSession()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var login = await client.GetAsync("/api/auth/login");
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var callback = await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal("/api/auth/me", Assert.Single(callback.Headers.GetValues("Location")));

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
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var setCookies = await AuthTestFactory.CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.User, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);
    }

    [Fact]
    public async Task Callback_AdminAccountGetsAdminRole()
    {
        using var factory = AuthTestFactory.Create();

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

        using var client = AuthTestFactory.CreateClient(factory);

        var setCookies = await AuthTestFactory.CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.Admin, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);

        using var verificationScope = factory.Services.CreateScope();
        var account = Assert.Single(verificationScope.ServiceProvider.GetRequiredService<AppDbContext>().Set<Account>());
        Assert.IsType<Admin>(account);
    }

    [Fact]
    public async Task Callback_ListedEmailGetsAdminRole()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(b => b.UseSetting("Admin:Emails", "OCTOCAT@example.com"));
        using var client = AuthTestFactory.CreateClient(factory);

        var setCookies = await AuthTestFactory.CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.Admin, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);
        using var scope = factory.Services.CreateScope();
        Assert.Single(scope.ServiceProvider.GetRequiredService<AppDbContext>().Admins);
    }

    [Fact]
    public async Task Callback_ListedExistingUserIsPromoted()
    {
        using var baseFactory = AuthTestFactory.Create(services =>
        {
            services.RemoveAll<IAccountTypeConverter>();
            services.AddScoped<IAccountTypeConverter, InMemoryAccountTypeConverter>();
        });
        using var factory = baseFactory.WithWebHostBuilder(b => b.UseSetting("Admin:Emails", "OCTOCAT@example.com"));

        using (var scope = factory.Services.CreateScope())
        {
            await TestAccounts.AddUserAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), "octocat");
        }

        using var client = AuthTestFactory.CreateClient(factory);

        var setCookies = await AuthTestFactory.CompleteLoginAsync(client);
        var principal = await AuthenticateSessionAsync(factory, setCookies);

        Assert.Equal(Roles.Admin, Assert.Single(principal.FindAll(ClaimTypes.Role)).Value);
    }

    [Fact]
    public async Task Callback_FailureReturnsErrorDetails()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/auth/callback?code=x&state=invalid-state");

        var body = await response.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var problem = System.Text.Json.JsonDocument.Parse(body);
        Assert.Equal(502, problem.RootElement.GetProperty("status").GetInt32());
        Assert.Equal("GitHub authentication failed.", problem.RootElement.GetProperty("detail").GetString());
        Assert.DoesNotContain("state", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Callback_DeactivatedAccount_ReturnsForbiddenProblem()
    {
        using var factory = AuthTestFactory.Create();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await TestAccounts.AddUserAsync(db, "octocat");
            user.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        using var client = AuthTestFactory.CreateClient(factory);
        var login = await client.GetAsync("/api/auth/login");
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        var callback = await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");

        Assert.Equal(HttpStatusCode.Forbidden, callback.StatusCode);
        Assert.Equal("application/problem+json", callback.Content.Headers.ContentType?.MediaType);
        using var problem = System.Text.Json.JsonDocument.Parse(await callback.Content.ReadAsStringAsync());
        Assert.Equal(403, problem.RootElement.GetProperty("status").GetInt32());
        Assert.Equal("The account is deactivated.", problem.RootElement.GetProperty("detail").GetString());
        Assert.DoesNotContain(
            callback.Headers.TryGetValues("Set-Cookie", out var cookies) ? cookies : [],
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
    }

    private const string FrontendUrl = "http://localhost:5173/";

    [Fact]
    public async Task Callback_FrontendConfigured_RedirectsToFrontendAndStartsSession()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = WithFrontend(baseFactory);
        using var client = AuthTestFactory.CreateClient(factory);

        var callback = await LoginAndCallbackAsync(client, "/api/auth/login");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal(FrontendUrl, Assert.Single(callback.Headers.GetValues("Location")));
        Assert.Contains(
            callback.Headers.GetValues("Set-Cookie"),
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("%2Fquestions", "http://localhost:5173/questions")]
    [InlineData("%2F%2Fevil.com", FrontendUrl)]
    public async Task Callback_FrontendConfigured_HonorsOnlySafeReturnUrl(string returnUrl, string expectedLocation)
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = WithFrontend(baseFactory);
        using var client = AuthTestFactory.CreateClient(factory);

        var callback = await LoginAndCallbackAsync(client, $"/api/auth/login?returnUrl={returnUrl}");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal(expectedLocation, Assert.Single(callback.Headers.GetValues("Location")));
    }

    [Fact]
    public async Task Callback_FrontendConfigured_FailureRedirectsWithLoginError()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = WithFrontend(baseFactory);
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/auth/callback?code=x&state=invalid-state");

        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.Equal("http://localhost:5173/?loginError=failed", Assert.Single(response.Headers.GetValues("Location")));
        Assert.NotEqual("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Empty(await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Callback_FrontendConfigured_DeactivatedAccountRedirectsWithoutSession()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = WithFrontend(baseFactory);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await TestAccounts.AddUserAsync(db, "octocat");
            user.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        using var client = AuthTestFactory.CreateClient(factory);

        var callback = await LoginAndCallbackAsync(client, "/api/auth/login");

        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal("http://localhost:5173/?loginError=deactivated", Assert.Single(callback.Headers.GetValues("Location")));
        Assert.DoesNotContain(
            callback.Headers.TryGetValues("Set-Cookie", out var cookies) ? cookies : [],
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Login_ThroughViteProxy_UsesProxyHostForRedirectUri()
    {
        using var factory = AuthTestFactory.Create();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("http://localhost:5173"),
            AllowAutoRedirect = false
        });

        var login = await client.GetAsync("/api/auth/login");

        Assert.Equal(HttpStatusCode.Redirect, login.StatusCode);
        var query = QueryHelpers.ParseQuery(login.Headers.Location!.Query);
        Assert.Equal("http://localhost:5173/api/auth/callback", query["redirect_uri"].ToString());
    }

    private static WebApplicationFactory<Program> WithFrontend(WebApplicationFactory<Program> factory) =>
        factory.WithWebHostBuilder(builder => builder.UseSetting("Frontend:Url", FrontendUrl));

    private static async Task<HttpResponseMessage> LoginAndCallbackAsync(HttpClient client, string loginPath)
    {
        var login = await client.GetAsync(loginPath);
        var state = QueryHelpers.ParseQuery(login.Headers.Location!.Query)["state"].ToString();

        return await client.GetAsync($"/api/auth/callback?code=test-code&state={Uri.EscapeDataString(state)}");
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
}
