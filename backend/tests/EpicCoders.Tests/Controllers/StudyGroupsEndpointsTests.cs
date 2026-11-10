using System.Net;
using System.Net.Http.Json;
using System.Text;

using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

using static EpicCoders.Tests.TestAccounts;

namespace EpicCoders.Tests.Controllers;

public class StudyGroupsEndpointsTests
{
    [Fact]
    public async Task Create_WithoutSession_ReturnsUnauthorized()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Graphs"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task CreateGetRenameDisband_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var create = await client.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Graphs"));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var group = (await create.Content.ReadFromJsonAsync<StudyGroupResponse>())!;
        Assert.Equal($"/api/study-groups/{group.Id}", create.Headers.Location!.AbsolutePath);
        Assert.Equal("octocat", Assert.Single(group.Members).Username);
        Assert.Equal(group.CreatorId, group.ManagerId);

        var get = await client.GetFromJsonAsync<StudyGroupResponse>($"/api/study-groups/{group.Id}");
        Assert.Equal("Graphs", get!.Name);

        var rename = await client.PutAsJsonAsync($"/api/study-groups/{group.Id}", new StudyGroupNameRequest("Trees"));
        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        Assert.Equal("Trees", (await rename.Content.ReadFromJsonAsync<StudyGroupResponse>())!.Name);

        var disband = await client.DeleteAsync($"/api/study-groups/{group.Id}");
        Assert.Equal(HttpStatusCode.NoContent, disband.StatusCode);

        var afterDisband = await client.GetAsync($"/api/study-groups/{group.Id}");
        Assert.Equal(HttpStatusCode.NotFound, afterDisband.StatusCode);
    }

    [Fact]
    public async Task List_ExcludesDisbandedGroups()
    {
        using var factory = AuthTestFactory.Create();
        var seededId = await SeedGroupAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);
        var group = (await (await client.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Mine"))).Content.ReadFromJsonAsync<StudyGroupResponse>())!;
        await client.DeleteAsync($"/api/study-groups/{group.Id}");

        var groups = await client.GetFromJsonAsync<List<StudyGroupResponse>>("/api/study-groups");

        Assert.Equal(seededId, Assert.Single(groups!).Id);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task Create_WithInvalidName_ReturnsBadRequest(string? name)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/study-groups", new { name });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTooLongName_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.PostAsJsonAsync(
            "/api/study-groups",
            new StudyGroupNameRequest(new string('a', StudyGroupNameRequest.NameMaxLength + 1)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Get_UnknownGroup_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);

        var response = await client.GetAsync("/api/study-groups/999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task RenameAndDisband_GroupManagedBySomeoneElse_ReturnForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var groupId = await SeedGroupAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);

        var rename = await client.PutAsJsonAsync($"/api/study-groups/{groupId}", new StudyGroupNameRequest("Hijacked"));
        var disband = await client.DeleteAsync($"/api/study-groups/{groupId}");

        Assert.Equal(HttpStatusCode.Forbidden, rename.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, disband.StatusCode);
    }

    [Fact]
    public async Task JoinThenLeave_SeededGroup_UpdatesMembers()
    {
        using var factory = AuthTestFactory.Create();
        var groupId = await SeedGroupAsync(factory, "alice");
        using var client = await LoggedInClientAsync(factory);

        var join = await client.PostAsync($"/api/study-groups/{groupId}/members", null);

        Assert.Equal(HttpStatusCode.OK, join.StatusCode);
        var joined = (await join.Content.ReadFromJsonAsync<StudyGroupResponse>())!;
        Assert.Contains(joined.Members, member => member.Username == "octocat");

        var leave = await client.DeleteAsync($"/api/study-groups/{groupId}/members/me");
        Assert.Equal(HttpStatusCode.NoContent, leave.StatusCode);

        var after = await client.GetFromJsonAsync<StudyGroupResponse>($"/api/study-groups/{groupId}");
        Assert.DoesNotContain(after!.Members, member => member.Username == "octocat");
    }

    [Fact]
    public async Task Leave_AsManager_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var group = (await (await client.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Mine"))).Content.ReadFromJsonAsync<StudyGroupResponse>())!;

        var response = await client.DeleteAsync($"/api/study-groups/{group.Id}/members/me");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task TransferManager_RemovesOldManagerRights()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var group = await CreateGroupAsync(client);
        var aliceId = await AddMemberAsync(factory, "alice", group.Id);

        var transfer = await client.PutAsJsonAsync($"/api/study-groups/{group.Id}/manager", new ManagerTransferRequest(aliceId));

        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        Assert.Equal(aliceId, (await transfer.Content.ReadFromJsonAsync<StudyGroupResponse>())!.ManagerId);
        var rename = await client.PutAsJsonAsync($"/api/study-groups/{group.Id}", new StudyGroupNameRequest("Mine"));
        Assert.Equal(HttpStatusCode.Forbidden, rename.StatusCode);
    }

    [Fact]
    public async Task TransferManager_ToNonMember_ReturnsConflict()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var group = await CreateGroupAsync(client);

        var response = await client.PutAsJsonAsync($"/api/study-groups/{group.Id}/manager", new ManagerTransferRequest(999));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Theory]
    [InlineData("{\"userId\": 0}")]
    [InlineData("{\"userId\": }")]
    public async Task TransferManager_WithInvalidBody_ReturnsBadRequest(string body)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await LoggedInClientAsync(factory);
        var group = await CreateGroupAsync(client);

        var response = await client.PutAsync(
            $"/api/study-groups/{group.Id}/manager",
            new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        using var admin = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await admin.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Graphs"));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Join_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var groupId = await SeedGroupAsync(factory, "alice");
        using var admin = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await admin.PostAsync($"/api/study-groups/{groupId}/members", null);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Join_UnknownOrDisbandedGroup_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var disbandedId = await SeedGroupAsync(factory, "alice");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.StudyGroups.FindAsync(disbandedId))!.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        using var client = await LoggedInClientAsync(factory);

        var unknown = await client.PostAsync("/api/study-groups/999999/members", null);
        var disbanded = await client.PostAsync($"/api/study-groups/{disbandedId}/members", null);

        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, disbanded.StatusCode);
    }

    private static async Task<StudyGroupResponse> CreateGroupAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/study-groups", new StudyGroupNameRequest("Mine"));
        return (await response.Content.ReadFromJsonAsync<StudyGroupResponse>())!;
    }

    private static async Task<int> AddMemberAsync(WebApplicationFactory<Program> factory, string username, int groupId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await AddUserAsync(db, username);
        var group = await db.StudyGroups.Include(g => g.Members).SingleAsync(g => g.Id == groupId);
        group.Members.Add(user);
        await db.SaveChangesAsync();
        return user.Id;
    }

    private static async Task<HttpClient> LoggedInClientAsync(WebApplicationFactory<Program> factory)
    {
        var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        return client;
    }

    private static async Task<int> SeedGroupAsync(WebApplicationFactory<Program> factory, string manager)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var managerUser = await AddUserAsync(db, manager);
        var group = new StudyGroup
        {
            Name = "Seeded",
            Creator = managerUser,
            Manager = managerUser,
            Members = [managerUser]
        };

        db.StudyGroups.Add(group);
        await db.SaveChangesAsync();
        return group.Id;
    }
}
