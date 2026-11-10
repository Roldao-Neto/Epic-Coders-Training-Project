using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.Extensions.DependencyInjection;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Controllers;

public class UsersEndpointsTests
{
    [Theory]
    [InlineData("/api/users/me")]
    [InlineData("/api/users/1")]
    public async Task AnyRoute_WithoutSession_ReturnsUnauthorized(string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(route)).StatusCode);
    }

    [Fact]
    public async Task Me_AfterAttempts_ReturnsMetricsAndListsWithoutEmail()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        var solvedId = await SeedQuestionAsync(factory, "Solved");
        var triedId = await SeedQuestionAsync(factory, "Tried");
        await client.PostAsJsonAsync($"/api/questions/{solvedId}/attempts", new AttemptRequest(Verdict.Accepted));
        await client.PostAsJsonAsync($"/api/questions/{triedId}/attempts", new AttemptRequest(Verdict.TimeLimit));

        var response = await client.GetAsync("/api/users/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("email", body, StringComparison.OrdinalIgnoreCase);
        var profile = JsonSerializer.Deserialize<UserProfileResponse>(body, JsonSerializerOptions.Web)!;
        Assert.Equal("octocat", profile.Username);
        Assert.Equal(2, profile.Metrics.Attempts);
        Assert.Equal(1, profile.Metrics.TimeLimit);
        Assert.Equal(solvedId, Assert.Single(profile.Solved).Id);
        Assert.Equal(triedId, Assert.Single(profile.Tried).Id);

        var byId = await client.GetFromJsonAsync<UserProfileResponse>($"/api/users/{profile.Id}");
        Assert.Equal(profile.Id, byId!.Id);
    }

    [Fact]
    public async Task Get_OtherUser_ReturnsProfile_AndAdminOrUnknownIsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        int aliceId, adminId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            aliceId = (await AddUserAsync(db, "alice")).Id;
            adminId = (await AddAdminAsync(db, "boss")).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var profile = await client.GetFromJsonAsync<UserProfileResponse>($"/api/users/{aliceId}");

        Assert.Equal("alice", profile!.Username);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/users/{adminId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/users/999")).StatusCode);
    }

    [Fact]
    public async Task Get_HidesDeletedQuestion()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        var questionId = await SeedQuestionAsync(factory, "Soon gone");
        await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new AttemptRequest(Verdict.Accepted));
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Questions.FindAsync(questionId))!.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        var profile = await client.GetFromJsonAsync<UserProfileResponse>("/api/users/me");

        Assert.Empty(profile!.Solved);
        Assert.Equal(1, profile.Metrics.Accepted);
    }

    [Fact]
    public async Task Me_AsAdmin_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/users/me")).StatusCode);
    }

    [Theory]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task VideoBan_ForUser_ReturnsForbidden(string method)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), "/api/users/1/video-ban"));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task VideoBan_AsAdmin_BansAndUnbansWithProfileFlag()
    {
        using var factory = AuthTestFactory.Create();
        int aliceId;
        using (var scope = factory.Services.CreateScope())
            aliceId = (await AddUserAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), "alice")).Id;
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PutAsync($"/api/users/{aliceId}/video-ban", null)).StatusCode);
        Assert.True((await client.GetFromJsonAsync<UserProfileResponse>($"/api/users/{aliceId}"))!.IsBannedFromVideos);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/users/{aliceId}/video-ban")).StatusCode);
        Assert.False((await client.GetFromJsonAsync<UserProfileResponse>($"/api/users/{aliceId}"))!.IsBannedFromVideos);
    }

    [Fact]
    public async Task VideoBan_AsAdminOnMissingUser_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsync("/api/users/999/video-ban", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync("/api/users/999/video-ban")).StatusCode);
    }

    private static async Task<int> SeedQuestionAsync(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> factory, string title)
    {
        using var scope = factory.Services.CreateScope();
        return (await AddQuestionAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), title)).Id;
    }
}
