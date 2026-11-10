using System.Net;
using System.Net.Http.Json;

using backend.Authorization;
using backend.Configuration;
using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Net.Http.Headers;

namespace EpicCoders.Tests.Controllers;

public class AuthSessionEndpointsTests
{
    [Fact]
    public async Task Me_WithoutSession_ReturnsUnauthorized()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Null(response.Headers.Location);
    }

    [Fact]
    public async Task Me_AfterLogin_ReturnsAccountClaims()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var me = await response.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(me);
        Assert.Equal("octocat", me.Username);
        Assert.Equal("octocat@example.com", me.Email);
        Assert.Equal(Roles.User, me.Role);
        Assert.Equal("The Octocat", me.GithubName);
        Assert.True(me.Id > 0);
    }

    [Fact]
    public async Task Me_ForAdmin_ReturnsAdminRole()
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
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var me = await response.Content.ReadFromJsonAsync<MeResponse>();
        Assert.NotNull(me);
        Assert.Equal(Roles.Admin, me.Role);
    }

    [Fact]
    public async Task Logout_ExpiresSessionCookieAndEndsAuthentication()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var logout = await client.PostAsync("/api/auth/logout", content: null);

        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        var setCookie = Assert.Single(
            logout.Headers.GetValues("Set-Cookie"),
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
        var cookie = SetCookieHeaderValue.Parse(setCookie);
        Assert.Equal(string.Empty, cookie.Value.ToString());
        Assert.True(cookie.Expires < DateTimeOffset.UtcNow);

        var me = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
    }

    [Fact]
    public async Task Logout_ReplayedSessionCookieIsRejected()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        var setCookies = await AuthTestFactory.CompleteLoginAsync(client);

        var sessionCookie = Assert.Single(
            setCookies,
            cookie => cookie.StartsWith($"{SessionOptions.CookieName}=", StringComparison.Ordinal));
        var cookieValue = sessionCookie[(SessionOptions.CookieName.Length + 1)..sessionCookie.IndexOf(';')];

        var logout = await client.PostAsync("/api/auth/logout", content: null);

        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);

        client.DefaultRequestHeaders.Add("Cookie", $"{SessionOptions.CookieName}={cookieValue}");
        var replay = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
    }
}
