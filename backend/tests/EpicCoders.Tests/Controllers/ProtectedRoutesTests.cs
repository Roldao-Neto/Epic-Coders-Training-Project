using System.Net;

using backend.Data;
using backend.Extensions;
using backend.Models;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace EpicCoders.Tests.Controllers;

[ApiController]
[Route("api/test-probe")]
public class ProbeController : ControllerBase
{
    [HttpGet("default")]
    public IActionResult Default() => Ok();

    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    [HttpGet("admin")]
    public IActionResult AdminOnly() => Ok();
}

public class ProtectedRoutesTests
{
    private const string DefaultRoute = "/api/test-probe/default";
    private const string AdminRoute = "/api/test-probe/admin";

    private static WebApplicationFactory<Program> CreateFactory() =>
        AuthTestFactory.Create(services =>
            services.AddControllers().AddApplicationPart(typeof(ProbeController).Assembly));

    [Theory]
    [InlineData(DefaultRoute)]
    [InlineData(AdminRoute)]
    public async Task ProtectedRoute_WithoutSession_ReturnsUnauthorized(string route)
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(route);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Null(response.Headers.Location);
    }

    [Fact]
    public async Task DefaultRoute_WithSession_ReturnsOk()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync(DefaultRoute);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task AdminRoute_ForUser_ReturnsForbidden()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync(AdminRoute);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Null(response.Headers.Location);
    }

    [Fact]
    public async Task AdminRoute_ForAdmin_ReturnsOk()
    {
        using var factory = CreateFactory();
        await WithDbAsync(factory, db =>
        {
            db.Admins.Add(new Admin { Username = "octocat", Email = "octocat@example.com", CreationDate = DateTime.UtcNow });
            return db.SaveChangesAsync();
        });
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync(AdminRoute);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Session_OfAccountDeactivatedAfterLogin_IsRejectedAndRevoked()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        await WithDbAsync(factory, async db =>
        {
            var account = await db.Users.SingleAsync();
            account.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        });

        var response = await client.GetAsync(DefaultRoute);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        await WithDbAsync(factory, async db => Assert.False(await db.SessionTickets.AnyAsync()));
    }

    private static async Task WithDbAsync(WebApplicationFactory<Program> factory, Func<AppDbContext, Task> action)
    {
        using var scope = factory.Services.CreateScope();
        await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }
}
