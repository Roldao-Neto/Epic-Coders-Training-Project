using System.Net.Http.Json;

using backend.Contracts;
using backend.Data.Seeding;

using Microsoft.AspNetCore.Hosting;

namespace EpicCoders.Tests.Controllers;

public class DevDataStartupTests
{
    [Fact]
    public void SeedOnStartup_OutsideDevelopment_FailsStartup()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Database:SeedOnStartup", "true");
            builder.UseEnvironment("Production");
        });

        var exception = Record.Exception(() => factory.CreateClient());

        var root = exception is AggregateException aggregate ? aggregate.InnerException : exception;
        Assert.IsType<InvalidOperationException>(root);
    }

    [Fact]
    public async Task SeedOnStartup_InDevelopment_SeedsContent()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory.WithWebHostBuilder(builder =>
            builder.UseSetting("Database:SeedOnStartup", "true"));
        using var anonymous = AuthTestFactory.CreateClient(factory);
        using var admin = await AuthTestFactory.CreateAdminClientAsync(factory);

        var roadmaps = await anonymous.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");
        var pending = await admin.GetFromJsonAsync<List<VideoResponse>>("/api/videos/pending");

        Assert.Equal(DevSeedData.IntroRoadmap, Assert.Single(roadmaps!).Title);
        Assert.Equal(DevSeedData.IterativeDfsVideo, Assert.Single(pending!).Title);
    }

    [Fact]
    public async Task SeedOnStartupDisabled_LeavesDatabaseEmpty()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory.WithWebHostBuilder(builder =>
            builder.UseSetting("Database:SeedOnStartup", "false"));
        using var client = AuthTestFactory.CreateClient(factory);

        var roadmaps = await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");

        Assert.Empty(roadmaps!);
    }
}
