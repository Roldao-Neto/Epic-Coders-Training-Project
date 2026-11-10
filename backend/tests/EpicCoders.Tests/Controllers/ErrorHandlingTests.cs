using System.Net;
using System.Text.Json;

using backend.Services;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using Npgsql;

namespace EpicCoders.Tests.Controllers;

public class UnmappedDomainException(string message) : DomainException(message);

[ApiController]
[AllowAnonymous]
[Route("api/test-errors")]
public class ErrorProbeController : ControllerBase
{
    private const string ProbeDetail = "probe detail";

    [HttpGet("invalid")]
    public IActionResult Invalid() => throw new InvalidInputException(ProbeDetail);

    [HttpGet("forbidden")]
    public IActionResult Forbidden() => throw new ForbiddenException(ProbeDetail);

    [HttpGet("not-found")]
    public IActionResult NotFoundProbe() => throw new NotFoundException(ProbeDetail);

    [HttpGet("conflict")]
    public IActionResult ConflictProbe() => throw new ConflictException(ProbeDetail);

    [HttpGet("unexpected")]
    public IActionResult Unexpected() => throw new InvalidOperationException("secret internals");

    [HttpGet("unmapped-domain")]
    public IActionResult UnmappedDomain() => throw new UnmappedDomainException("secret internals");

    [HttpGet("unique-violation")]
    public IActionResult UniqueViolation() => throw new DbUpdateException("probe",
        new PostgresException("duplicate key", "ERROR", "ERROR", PostgresErrorCodes.UniqueViolation));

    [HttpGet("concurrency")]
    public IActionResult Concurrency() => throw new DbUpdateConcurrencyException("probe");

    [HttpGet("other-db-error")]
    public IActionResult OtherDbError() => throw new DbUpdateException("probe",
        new PostgresException("fk", "ERROR", "ERROR", PostgresErrorCodes.ForeignKeyViolation));
}

public class ErrorHandlingTests
{
    private static WebApplicationFactory<Program> CreateFactory() =>
        AuthTestFactory.Create(services =>
            services.AddControllers().AddApplicationPart(typeof(ErrorProbeController).Assembly));

    [Theory]
    [InlineData("invalid", HttpStatusCode.BadRequest)]
    [InlineData("forbidden", HttpStatusCode.Forbidden)]
    [InlineData("not-found", HttpStatusCode.NotFound)]
    [InlineData("conflict", HttpStatusCode.Conflict)]
    public async Task DomainException_ReturnsMappedProblemDetails(string action, HttpStatusCode expectedStatus)
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync($"/api/test-errors/{action}");

        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal((int)expectedStatus, body.RootElement.GetProperty("status").GetInt32());
        Assert.Equal("probe detail", body.RootElement.GetProperty("detail").GetString());
        Assert.False(string.IsNullOrEmpty(body.RootElement.GetProperty("traceId").GetString()));
    }

    [Fact]
    public async Task UnexpectedException_ReturnsGenericProblemWithoutLeak()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/test-errors/unexpected");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var raw = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("secret internals", raw);
        using var body = JsonDocument.Parse(raw);
        Assert.Equal("An unexpected error occurred.", body.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task UnmappedDomainException_ReturnsGenericProblemWithoutLeak()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/test-errors/unmapped-domain");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var raw = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("secret internals", raw);
        using var body = JsonDocument.Parse(raw);
        Assert.Equal(500, body.RootElement.GetProperty("status").GetInt32());
    }

    [Theory]
    [InlineData("unique-violation")]
    [InlineData("concurrency")]
    public async Task DatabaseConflict_ReturnsConflictProblemWithoutLeak(string action)
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync($"/api/test-errors/{action}");

        await AssertProblemAsync(response, HttpStatusCode.Conflict);
        var raw = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("duplicate key", raw);
        Assert.Contains("The request conflicted with a concurrent change; retry it.", raw);
    }

    [Fact]
    public async Task OtherDatabaseError_ReturnsInternalServerError()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/test-errors/other-db-error");

        await AssertProblemAsync(response, HttpStatusCode.InternalServerError);
    }

    [Fact]
    public async Task Unauthenticated_ReturnsProblemWithoutRedirect()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/teams");

        await AssertProblemAsync(response, HttpStatusCode.Unauthorized);
        Assert.Null(response.Headers.Location);
    }

    [Fact]
    public async Task UnknownRoute_ReturnsNotFoundProblem()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync("/api/does-not-exist");

        await AssertProblemAsync(response, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task WrongMethod_ReturnsMethodNotAllowedProblem()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.DeleteAsync("/api/teams");

        await AssertProblemAsync(response, HttpStatusCode.MethodNotAllowed);
    }

    [Fact]
    public async Task AdminOnlyRoute_ForUser_ReturnsForbiddenProblem()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync("/api/videos/pending");

        await AssertProblemAsync(response, HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task LoginChallenge_StillRedirectsToGitHub()
    {
        using var factory = CreateFactory();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/auth/login");

        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.Equal("github.com", response.Headers.Location!.Host);
    }

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode expectedStatus)
    {
        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal((int)expectedStatus, body.RootElement.GetProperty("status").GetInt32());
    }
}
