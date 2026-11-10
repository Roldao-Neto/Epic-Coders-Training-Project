using System.Net;
using System.Net.Http.Json;
using System.Text;

using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

using static EpicCoders.Tests.TestAccounts;

namespace EpicCoders.Tests.Controllers;

public class TeamsEndpointsTests
{
    [Fact]
    public async Task Create_WithoutSession_ReturnsUnauthorized()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.PostAsJsonAsync("/api/teams", new TeamNameRequest("Epic"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task CreateGetRenameDisband_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var create = await client.PostAsJsonAsync("/api/teams", new TeamNameRequest("Epic"));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var team = (await create.Content.ReadFromJsonAsync<TeamResponse>())!;
        Assert.Equal($"/api/teams/{team.Id}", create.Headers.Location!.AbsolutePath);
        Assert.Equal("octocat", Assert.Single(team.Members).Username);
        Assert.Equal(team.CreatorId, team.ManagerId);

        var get = await client.GetFromJsonAsync<TeamResponse>($"/api/teams/{team.Id}");
        Assert.Equal("Epic", get!.Name);

        var rename = await client.PutAsJsonAsync($"/api/teams/{team.Id}", new TeamNameRequest("Epic Coders"));
        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        Assert.Equal("Epic Coders", (await rename.Content.ReadFromJsonAsync<TeamResponse>())!.Name);

        var disband = await client.DeleteAsync($"/api/teams/{team.Id}");
        Assert.Equal(HttpStatusCode.NoContent, disband.StatusCode);

        var afterDisband = await client.GetAsync($"/api/teams/{team.Id}");
        Assert.Equal(HttpStatusCode.NotFound, afterDisband.StatusCode);
    }

    [Fact]
    public async Task List_ExcludesDisbandedTeams()
    {
        using var factory = AuthTestFactory.Create();
        var seededId = await SeedTeamAsync(factory, "alice", "bob");
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);
        await client.DeleteAsync($"/api/teams/{team.Id}");

        var teams = await client.GetFromJsonAsync<List<TeamResponse>>("/api/teams");

        var listed = Assert.Single(teams!);
        Assert.Equal(seededId, listed.Id);
        Assert.Equal(["alice", "bob"], listed.Members.Select(member => member.Username));
    }

    [Fact]
    public async Task Metrics_ReflectMemberAttempts_AndDisbandedIs404()
    {
        using var factory = AuthTestFactory.Create();
        int questionId;
        using (var scope = factory.Services.CreateScope())
            questionId = (await TestContent.AddQuestionAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>())).Id;
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);
        await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new { verdict = "Accepted" });

        var metrics = await client.GetFromJsonAsync<MetricResponse>($"/api/teams/{team.Id}/metrics");
        Assert.Equal(1, metrics!.Attempts);
        Assert.Equal(1, metrics.Accepted);

        await client.DeleteAsync($"/api/teams/{team.Id}");
        var afterDisband = await client.GetAsync($"/api/teams/{team.Id}/metrics");
        Assert.Equal(HttpStatusCode.NotFound, afterDisband.StatusCode);
    }

    [Fact]
    public async Task Metrics_WithoutSession_ReturnsUnauthorized()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/api/teams/1/metrics");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Create_WhenAlreadyInTeam_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        await client.PostAsJsonAsync("/api/teams", new TeamNameRequest("First"));

        var response = await client.PostAsJsonAsync("/api/teams", new TeamNameRequest("Second"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(409, problem!.Status);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task Create_WithInvalidName_ReturnsBadRequest(string? name)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/teams", new { name });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTooLongName_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/teams", new TeamNameRequest(new string('a', TeamNameRequest.NameMaxLength + 1)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Get_UnknownTeam_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.GetAsync("/api/teams/999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task RenameAndDisband_TeamManagedBySomeoneElse_ReturnForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var teamId = await SeedTeamAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);

        var rename = await client.PutAsJsonAsync($"/api/teams/{teamId}", new TeamNameRequest("Hijacked"));
        var disband = await client.DeleteAsync($"/api/teams/{teamId}");

        Assert.Equal(HttpStatusCode.Forbidden, rename.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, disband.StatusCode);
    }

    [Fact]
    public async Task JoinThenLeave_UpdatesMembers()
    {
        using var factory = AuthTestFactory.Create();
        var teamId = await SeedTeamAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);

        var join = await client.PostAsync($"/api/teams/{teamId}/members", content: null);

        Assert.Equal(HttpStatusCode.OK, join.StatusCode);
        var joined = (await join.Content.ReadFromJsonAsync<TeamResponse>())!;
        Assert.Equal(["alice", "octocat"], joined.Members.Select(member => member.Username));

        var leave = await client.DeleteAsync($"/api/teams/{teamId}/members/me");

        Assert.Equal(HttpStatusCode.NoContent, leave.StatusCode);
        var team = await client.GetFromJsonAsync<TeamResponse>($"/api/teams/{teamId}");
        Assert.Equal("alice", Assert.Single(team!.Members).Username);
    }

    [Fact]
    public async Task Join_FullTeam_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        var teamId = await SeedTeamAsync(factory, "alice", "bob", "carol");
        using var client = await LoggedInClientAsync(factory);

        var response = await client.PostAsync($"/api/teams/{teamId}/members", content: null);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Leave_AsManager_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);

        var response = await client.DeleteAsync($"/api/teams/{team.Id}/members/me");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task TransferManager_RemovesOldManagerRights()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);
        var aliceId = await AddMemberAsync(factory, "alice", team.Id);

        var transfer = await client.PutAsJsonAsync($"/api/teams/{team.Id}/manager", new ManagerTransferRequest(aliceId));

        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        Assert.Equal(aliceId, (await transfer.Content.ReadFromJsonAsync<TeamResponse>())!.ManagerId);
        var rename = await client.PutAsJsonAsync($"/api/teams/{team.Id}", new TeamNameRequest("Mine"));
        Assert.Equal(HttpStatusCode.Forbidden, rename.StatusCode);
    }

    [Fact]
    public async Task TransferManager_ToNonMember_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);

        var response = await client.PutAsJsonAsync($"/api/teams/{team.Id}/manager", new ManagerTransferRequest(999));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData("{\"userId\": 0}")]
    [InlineData("{\"userId\": }")]
    public async Task TransferManager_WithInvalidBody_ReturnsBadRequest(string body)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var team = await CreateTeamAsync(client);

        var response = await client.PutAsync(
            $"/api/teams/{team.Id}/manager",
            new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        using var admin = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await admin.PostAsJsonAsync("/api/teams", new TeamNameRequest("Epic"));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Join_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var teamId = await SeedTeamAsync(factory, "alice");
        using var admin = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await admin.PostAsync($"/api/teams/{teamId}/members", content: null);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Join_UnknownOrDisbandedTeam_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var disbandedId = await SeedTeamAsync(factory, "alice");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Teams.FindAsync(disbandedId))!.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        using var client = await LoggedInClientAsync(factory);

        var unknown = await client.PostAsync("/api/teams/999999/members", content: null);
        var disbanded = await client.PostAsync($"/api/teams/{disbandedId}/members", content: null);

        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, disbanded.StatusCode);
    }

    [Fact]
    public async Task Join_WhenAlreadyInTeam_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        var otherTeamId = await SeedTeamAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);
        await CreateTeamAsync(client);

        var response = await client.PostAsync($"/api/teams/{otherTeamId}/members", content: null);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    private static async Task<TeamResponse> CreateTeamAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/teams", new TeamNameRequest("Epic"));
        return (await response.Content.ReadFromJsonAsync<TeamResponse>())!;
    }

    private static async Task<int> AddMemberAsync(WebApplicationFactory<Program> factory, string username, int teamId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await AddUserAsync(db, username);
        user.Team = await db.Teams.FindAsync(teamId);
        await db.SaveChangesAsync();
        return user.Id;
    }

    private static async Task<HttpClient> LoggedInClientAsync(WebApplicationFactory<Program> factory)
    {
        var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        return client;
    }

    private static async Task<int> SeedTeamAsync(WebApplicationFactory<Program> factory, string manager, params string[] otherMembers)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var managerUser = await AddUserAsync(db, manager);
        var team = new Team
        {
            Name = "Seeded",
            CreationDate = DateTime.UtcNow,
            Creator = managerUser,
            Manager = managerUser,
            Members = [managerUser],
            Metrics = new Metric()
        };
        foreach (var member in otherMembers)
            team.Members.Add(await AddUserAsync(db, member));

        db.Teams.Add(team);
        await db.SaveChangesAsync();
        return team.Id;
    }
}
