using System.Net;
using System.Text.Json;

using Microsoft.AspNetCore.Hosting;

namespace EpicCoders.Tests.Controllers;

public class ApiDocumentationTests
{
    private const string DocumentPath = "/openapi/v1.json";
    private const string SwaggerUiPath = "/swagger/index.html";

    [Fact]
    public async Task Document_IsServedAnonymously()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(DocumentPath);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);

        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = document.RootElement;
        Assert.StartsWith("3.", root.GetProperty("openapi").GetString());
        Assert.Equal("Epic Coders API", root.GetProperty("info").GetProperty("title").GetString());

        var paths = root.GetProperty("paths");
        Assert.True(paths.TryGetProperty("/api/teams", out _));
        Assert.True(paths.TryGetProperty("/api/auth/me", out _));
        Assert.True(paths.TryGetProperty("/api/roadmaps/{id}", out _));
    }

    [Fact]
    public async Task SwaggerUi_IsServedAnonymously()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(SwaggerUiPath);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData(DocumentPath)]
    [InlineData(SwaggerUiPath)]
    public async Task OutsideDevelopment_AnswersNotFound(string path)
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseEnvironment("Production"));
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData(DocumentPath)]
    [InlineData(SwaggerUiPath)]
    public async Task OutsideDevelopment_WithoutSession_AnswersUnauthorized(string path)
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseEnvironment("Production"));
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
