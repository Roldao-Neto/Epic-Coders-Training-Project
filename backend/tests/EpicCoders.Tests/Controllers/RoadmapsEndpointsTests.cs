using System.Net;
using System.Net.Http.Json;

using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace EpicCoders.Tests.Controllers;

public class RoadmapsEndpointsTests
{
    private static readonly RoadmapRequest ValidRequest = new("Graphs", true);

    [Theory]
    [InlineData("POST", "/api/roadmaps")]
    [InlineData("PUT", "/api/roadmaps/1")]
    [InlineData("DELETE", "/api/roadmaps/1")]
    public async Task AnyRoute_WithoutSession_ReturnsUnauthorized(string method, string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), route));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Reads_WithoutSession_ShowOnlyOpenAccessRoadmaps()
    {
        using var factory = AuthTestFactory.Create();
        var (openId, closedId, closedChildId) = await SeedOpenAndClosedAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);

        var list = await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");
        var open = await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{openId}");

        Assert.Equal(openId, Assert.Single(list!).Id);
        Assert.Empty(open!.Children);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/roadmaps/{closedId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/roadmaps/{closedChildId}")).StatusCode);
    }

    [Fact]
    public async Task Get_OpenChildOfClosedParent_HidesParentIdFromAnonymousOnly()
    {
        using var factory = AuthTestFactory.Create();
        int closedId, openChildId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var closed = await TestContent.AddRoadmapAsync(db, "Closed");
            var openChild = await TestContent.AddRoadmapAsync(db, "Open child", isOpenAccess: true, parent: closed);
            (closedId, openChildId) = (closed.Id, openChild.Id);
        }
        using var anonymous = AuthTestFactory.CreateClient(factory);
        using var member = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(member);

        var seenByAnonymous = await anonymous.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{openChildId}");
        var seenByMember = await member.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{openChildId}");

        Assert.Null(seenByAnonymous!.ParentId);
        Assert.Equal(closedId, seenByMember!.ParentId);
    }

    [Fact]
    public async Task Reads_WithSession_ShowClosedRoadmaps()
    {
        using var factory = AuthTestFactory.Create();
        var (openId, closedId, closedChildId) = await SeedOpenAndClosedAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var list = await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");
        var open = await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{openId}");

        Assert.Equal([openId, closedId], list!.Select(roadmap => roadmap.Id));
        Assert.Equal(closedChildId, Assert.Single(open!.Children).Id);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/roadmaps/{closedId}")).StatusCode);
    }

    [Fact]
    public async Task Writes_ForUser_ReturnForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/roadmaps", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"/api/roadmaps/{roadmapId}", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/roadmaps/{roadmapId}")).StatusCode);
    }

    [Fact]
    public async Task Reads_ForUser_ReturnOk()
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var list = await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");
        var roadmap = await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{roadmapId}");

        Assert.Equal(roadmapId, Assert.Single(list!).Id);
        Assert.Equal(roadmapId, roadmap!.Id);
    }

    [Fact]
    public async Task CreateGetUpdateDelete_ForAdmin_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var create = await client.PostAsJsonAsync("/api/roadmaps", ValidRequest);

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var roadmap = (await create.Content.ReadFromJsonAsync<RoadmapResponse>())!;
        Assert.Equal($"/api/roadmaps/{roadmap.Id}", create.Headers.Location!.AbsolutePath);
        Assert.True(roadmap.IsOpenAccess);

        var update = await client.PutAsJsonAsync($"/api/roadmaps/{roadmap.Id}", new RoadmapRequest("Trees", false));
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var updated = (await update.Content.ReadFromJsonAsync<RoadmapResponse>())!;
        Assert.Equal("Trees", updated.Title);
        Assert.False(updated.IsOpenAccess);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/roadmaps/{roadmap.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/roadmaps/{roadmap.Id}")).StatusCode);
    }

    [Fact]
    public async Task CreateChild_ShowsParentIdAndChildren()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);
        var parent = (await (await client.PostAsJsonAsync("/api/roadmaps", ValidRequest)).Content.ReadFromJsonAsync<RoadmapResponse>())!;

        var create = await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("BFS", false, parent.Id));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var child = (await create.Content.ReadFromJsonAsync<RoadmapResponse>())!;
        Assert.Equal(parent.Id, child.ParentId);
        var fetched = (await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{parent.Id}"))!;
        Assert.Equal(child.Id, Assert.Single(fetched.Children).Id);
        Assert.Equal(parent.Id, Assert.Single((await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps"))!).Id);
        Assert.Equal(HttpStatusCode.Conflict, (await client.DeleteAsync($"/api/roadmaps/{parent.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PutAsJsonAsync($"/api/roadmaps/{parent.Id}", new RoadmapRequest("Graphs", true, child.Id))).StatusCode);
    }

    [Fact]
    public async Task Create_WithUnknownParent_ReturnsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("X", true, 999))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("X", true, 0))).StatusCode);
    }

    [Theory]
    [InlineData("   ")]
    [InlineData("")]
    public async Task Create_WithBlankTitle_ReturnsBadRequest(string title)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest(title, true));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Position_RoundTripsAndOrdersSiblings()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);
        var late = (await (await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("Late", true, null, 5))).Content.ReadFromJsonAsync<RoadmapResponse>())!;
        var early = (await (await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("Early", true, null, 1))).Content.ReadFromJsonAsync<RoadmapResponse>())!;

        Assert.Equal(5, late.Position);
        Assert.Equal([early.Id, late.Id], (await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps"))!.Select(roadmap => roadmap.Id));

        var update = await client.PutAsJsonAsync($"/api/roadmaps/{late.Id}", new RoadmapRequest("Late", true, null, 0));
        Assert.Equal(0, (await update.Content.ReadFromJsonAsync<RoadmapResponse>())!.Position);
    }

    [Fact]
    public async Task Create_WithNegativePosition_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest("X", true, null, -1));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTooLongTitle_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/roadmaps", new RoadmapRequest(new string('a', 201), true));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task UpdateAndDelete_OfUnknownOrDeletedRoadmap_ReturnNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var deletedId = await SeedRoadmapAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/roadmaps/999", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync("/api/roadmaps/999")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/roadmaps/{deletedId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/roadmaps/{deletedId}", ValidRequest)).StatusCode);
    }

    [Fact]
    public async Task List_ExcludesDeletedRoadmaps()
    {
        using var factory = AuthTestFactory.Create();
        var activeId = await SeedRoadmapAsync(factory);
        await SeedRoadmapAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var list = await client.GetFromJsonAsync<List<RoadmapResponse>>("/api/roadmaps");

        Assert.Equal(activeId, Assert.Single(list!).Id);
    }

    [Fact]
    public async Task Get_HidesDeletedAttachedVideo()
    {
        using var factory = AuthTestFactory.Create();
        var (roadmapId, videoId) = await SeedRoadmapWithVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Videos.FindAsync(videoId))!.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        Assert.Empty((await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{roadmapId}"))!.Videos);
    }

    [Fact]
    public async Task Get_OpenRoadmapWithoutSession_CarriesVideoAuthorUsername()
    {
        using var factory = AuthTestFactory.Create();
        int roadmapId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            var roadmap = await TestContent.AddRoadmapAsync(db, isOpenAccess: true);
            roadmapId = roadmap.Id;
            await TestContent.AddVideoAsync(db, author: author, roadmap: roadmap);
            await TestContent.AddVideoAsync(db, roadmap: roadmap, position: 1);
        }
        using var anonymous = AuthTestFactory.CreateClient(factory);

        var roadmapResponse = await anonymous.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{roadmapId}");

        Assert.Equal(["alice", null], roadmapResponse!.Videos.Select(video => video.AuthorUsername));
    }

    [Fact]
    public async Task Get_RejectedVideo_ShowsReasonToAuthor_HiddenFromOthers()
    {
        const string reason = "Audio inaudible.";
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        int othersVideoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var roadmap = await db.Roadmaps.FindAsync(roadmapId);
            othersVideoId = (await TestContent.AddVideoAsync(db, author: await TestAccounts.AddUserAsync(db, "alice"), roadmap: roadmap, position: 1)).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        var created = await client.PostAsJsonAsync("/api/videos", new VideoCreateRequest("https://example.com/v", "Two Sum solved", 300, roadmapId));
        var ownVideoId = (await created.Content.ReadFromJsonAsync<VideoResponse>())!.Id;
        using (var scope = factory.Services.CreateScope())
        {
            var videos = new VideoService(scope.ServiceProvider.GetRequiredService<AppDbContext>());
            await videos.RejectAsync(ownVideoId, new VideoRejectRequest(reason));
            await videos.RejectAsync(othersVideoId, new VideoRejectRequest(reason));
        }

        var roadmapVideo = Assert.Single((await client.GetFromJsonAsync<RoadmapResponse>($"/api/roadmaps/{roadmapId}"))!.Videos);

        Assert.Equal((ownVideoId, VideoStatus.Rejected, reason), (roadmapVideo.Id, roadmapVideo.Status, roadmapVideo.RejectionReason));
    }

    private static async Task<(int RoadmapId, int VideoId)> SeedRoadmapWithVideoAsync(WebApplicationFactory<Program> factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var roadmap = await TestContent.AddRoadmapAsync(db, "Graphs");
        var video = await TestContent.AddVideoAsync(db, roadmap: roadmap);
        return (roadmap.Id, video.Id);
    }

    private static async Task<(int OpenId, int ClosedId, int ClosedChildId)> SeedOpenAndClosedAsync(WebApplicationFactory<Program> factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var open = await TestContent.AddRoadmapAsync(db, "Open", isOpenAccess: true);
        var closed = await TestContent.AddRoadmapAsync(db, "Closed");
        var closedChild = await TestContent.AddRoadmapAsync(db, "Closed child", parent: open);
        return (open.Id, closed.Id, closedChild.Id);
    }

    private static async Task<int> SeedRoadmapAsync(WebApplicationFactory<Program> factory, bool deleted = false)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await TestContent.AddRoadmapAsync(db, deleted: deleted)).Id;
    }
}
