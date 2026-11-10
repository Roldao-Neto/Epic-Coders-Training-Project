using System.Net;

using Microsoft.AspNetCore.Hosting;

namespace EpicCoders.Tests.Controllers;

public class HealthCheckTests
{
    private const string HealthPath = "/health";

    [Fact]
    public async Task Health_IsHealthyAnonymously()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(HealthPath);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task MigrateOnStartupDisabled_StartsWithoutMigrating()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseSetting("Database:MigrateOnStartup", "false"));
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync(HealthPath);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
