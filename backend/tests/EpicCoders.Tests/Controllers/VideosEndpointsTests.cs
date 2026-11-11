using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace EpicCoders.Tests.Controllers;

public class VideosEndpointsTests
{
    private static readonly VideoRequest ValidRequest = new("https://example.com/v", "Two Sum solved", 300);

    private static VideoCreateRequest CreateRequest(int? roadmapId, string url = "https://example.com/v", string title = "Two Sum solved", int seconds = 300) =>
        new(url, title, seconds, roadmapId);

    private static async Task<int> SeedRoadmapAsync(WebApplicationFactory<Program> factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await TestContent.AddRoadmapAsync(db)).Id;
    }

    [Theory]
    [InlineData("GET", "/api/videos")]
    [InlineData("GET", "/api/videos/1")]
    [InlineData("GET", "/api/videos/1/questions")]
    [InlineData("POST", "/api/videos")]
    [InlineData("PUT", "/api/videos/1")]
    [InlineData("DELETE", "/api/videos/1")]
    [InlineData("POST", "/api/videos/1/like")]
    [InlineData("POST", "/api/videos/1/dislike")]
    [InlineData("GET", "/api/videos/pending")]
    [InlineData("POST", "/api/videos/1/approve")]
    [InlineData("POST", "/api/videos/1/reject")]
    [InlineData("PUT", "/api/videos/1/placement")]
    public async Task AnyRoute_WithoutSession_ReturnsUnauthorized(string method, string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), route));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Create_ForUser_ReturnsCreatedPending()
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var create = await client.PostAsJsonAsync("/api/videos", CreateRequest(roadmapId));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var video = (await create.Content.ReadFromJsonAsync<VideoResponse>())!;
        Assert.Equal(VideoStatus.Pending, video.Status);
        Assert.Equal(roadmapId, video.RoadmapId);
        Assert.NotNull(video.AuthorId);
        Assert.Equal("octocat", video.AuthorUsername);
        using var json = JsonDocument.Parse(await create.Content.ReadAsStringAsync());
        Assert.Equal("octocat", json.RootElement.GetProperty("authorUsername").GetString());
        Assert.Equal($"/api/videos/{video.Id}", create.Headers.Location!.AbsolutePath);
    }

    [Fact]
    public async Task Create_WithoutRoadmapId_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PostAsJsonAsync("/api/videos", CreateRequest(null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_ForBannedUser_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Users.Single().VideoBannedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        var response = await client.PostAsJsonAsync("/api/videos", CreateRequest(roadmapId));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Writes_ForUserOnAnotherUsersApprovedVideo_ReturnForbidden()
    {
        using var factory = AuthTestFactory.Create();
        int videoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            videoId = (await TestContent.AddVideoAsync(db, author: author)).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"/api/videos/{videoId}", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/videos/{videoId}")).StatusCode);
    }

    [Fact]
    public async Task Update_ByAdminOfUserVideo_KeepsStatus()
    {
        using var factory = AuthTestFactory.Create();
        int videoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            videoId = (await TestContent.AddVideoAsync(db, author: author, status: VideoStatus.Pending)).Id;
        }
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var update = await client.PutAsJsonAsync($"/api/videos/{videoId}", ValidRequest);

        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        Assert.Equal(VideoStatus.Pending, (await update.Content.ReadFromJsonAsync<VideoResponse>())!.Status);
    }

    [Fact]
    public async Task Reads_ForUser_ReturnOk()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var list = await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos");
        var video = await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}");

        Assert.Equal(videoId, Assert.Single(list!).Id);
        Assert.Equal(videoId, video!.Id);
    }

    [Fact]
    public async Task CreateGetUpdateDelete_ForAdmin_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var create = await client.PostAsJsonAsync("/api/videos", CreateRequest(roadmapId));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var video = (await create.Content.ReadFromJsonAsync<VideoResponse>())!;
        Assert.Equal($"/api/videos/{video.Id}", create.Headers.Location!.AbsolutePath);
        Assert.Equal(300, video.DurationSeconds);
        Assert.Equal(VideoStatus.Approved, video.Status);
        Assert.NotNull(video.AuthorId);
        Assert.Equal("octocat", video.AuthorUsername);

        var update = await client.PutAsJsonAsync($"/api/videos/{video.Id}",
            new VideoRequest("https://example.com/w", "Three Sum solved", 600));
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var updated = (await update.Content.ReadFromJsonAsync<VideoResponse>())!;
        Assert.Equal("Three Sum solved", updated.Title);
        Assert.Equal(600, updated.DurationSeconds);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/videos/{video.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{video.Id}")).StatusCode);
    }

    [Theory]
    [InlineData("not-a-url", "Title", 10)]
    [InlineData("ftp://example.com/v", "Title", 10)]
    [InlineData("https://example.com/v", "   ", 10)]
    [InlineData("https://example.com/v", "Title", -1)]
    [InlineData("https://example.com/v", "Title", 86401)]
    public async Task Create_WithInvalidBody_ReturnsBadRequest(string url, string title, int durationSeconds)
    {
        using var factory = AuthTestFactory.Create();
        var roadmapId = await SeedRoadmapAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/videos", CreateRequest(roadmapId, url, title, durationSeconds));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task UpdateAndDelete_OfUnknownOrDeletedVideo_ReturnNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var deletedId = await SeedVideoAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/videos/999", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync("/api/videos/999")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{deletedId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/videos/{deletedId}", ValidRequest)).StatusCode);
    }

    [Fact]
    public async Task List_ExcludesDeletedVideos()
    {
        using var factory = AuthTestFactory.Create();
        var activeId = await SeedVideoAsync(factory);
        await SeedVideoAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var list = await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos");

        Assert.Equal(activeId, Assert.Single(list!).Id);
    }

    [Fact]
    public async Task LikeAndDislike_ForUser_ReturnReactionState()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var like = await client.PostAsync($"/api/videos/{videoId}/like", null);
        Assert.Equal(HttpStatusCode.OK, like.StatusCode);
        Assert.Equal(new ReactionResponse(1, 0, true, false), await like.Content.ReadFromJsonAsync<ReactionResponse>());

        var dislike = await client.PostAsync($"/api/videos/{videoId}/dislike", null);
        Assert.Equal(new ReactionResponse(0, 1, false, true), await dislike.Content.ReadFromJsonAsync<ReactionResponse>());

        var video = await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}");
        Assert.Equal(0, video!.Likes);
        Assert.Equal(1, video.Dislikes);
    }

    [Fact]
    public async Task Like_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync($"/api/videos/{videoId}/like", null)).StatusCode);
    }

    [Fact]
    public async Task Questions_ListsLinkedActiveQuestions_AndNotFoundForDeletedVideo()
    {
        using var factory = AuthTestFactory.Create();
        int videoId, deletedVideoId, questionId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var video = await TestContent.AddVideoAsync(db);
            deletedVideoId = (await TestContent.AddVideoAsync(db, deleted: true)).Id;
            questionId = (await TestContent.AddQuestionAsync(db, "Linked", video: video)).Id;
            await TestContent.AddQuestionAsync(db, "Deleted", deleted: true, video: video);
            await TestContent.AddQuestionAsync(db, "Unlinked");
            videoId = video.Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var questions = await client.GetFromJsonAsync<QuestionResponse[]>($"/api/videos/{videoId}/questions");

        var linked = Assert.Single(questions!);
        Assert.Equal(questionId, linked.Id);
        Assert.Equal(videoId, linked.VideoSolutionId);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{deletedVideoId}/questions")).StatusCode);
    }

    [Fact]
    public async Task Get_ForUser_HidesPendingOfOthersAndExposesNewFieldsOnApproved()
    {
        using var factory = AuthTestFactory.Create();
        int pendingId, approvedId, authorId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            authorId = author.Id;
            pendingId = (await TestContent.AddVideoAsync(db, author: author, status: VideoStatus.Pending)).Id;
            approvedId = (await TestContent.AddVideoAsync(db, author: author, position: 2)).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{pendingId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{pendingId}/questions")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync($"/api/videos/{pendingId}/like", null)).StatusCode);
        var list = await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos");
        Assert.Equal(approvedId, Assert.Single(list!).Id);

        var video = await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{approvedId}");
        Assert.Equal(authorId, video!.AuthorId);
        Assert.Equal("alice", video.AuthorUsername);
        Assert.Equal("alice", Assert.Single(list!).AuthorUsername);
        Assert.Null(video.RoadmapId);
        Assert.Equal(2, video.Position);
        Assert.Equal(VideoStatus.Approved, video.Status);
    }

    [Theory]
    [InlineData("GET", "/api/videos/pending")]
    [InlineData("POST", "/api/videos/1/approve")]
    [InlineData("POST", "/api/videos/1/reject")]
    [InlineData("PUT", "/api/videos/1/placement")]
    public async Task Moderation_ForUser_ReturnsForbidden(string method, string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), route));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task PendingApproveReject_ForAdmin_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        int videoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            videoId = (await TestContent.AddVideoAsync(db, author: author, status: VideoStatus.Pending)).Id;
        }
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var pending = await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos/pending");
        Assert.Equal(videoId, Assert.Single(pending!).Id);

        var approve = await client.PostAsync($"/api/videos/{videoId}/approve", null);
        Assert.Equal(HttpStatusCode.OK, approve.StatusCode);
        Assert.Equal(VideoStatus.Approved, (await approve.Content.ReadFromJsonAsync<VideoResponse>())!.Status);
        Assert.Empty((await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos/pending"))!);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsync($"/api/videos/{videoId}/approve", null)).StatusCode);

        var reject = await client.PostAsJsonAsync($"/api/videos/{videoId}/reject", new { reason = "Audio inaudible." });
        Assert.Equal(VideoStatus.Rejected, (await reject.Content.ReadFromJsonAsync<VideoResponse>())!.Status);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/videos/{videoId}/reject", new { reason = "Audio inaudible." })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync("/api/videos/999/approve", null)).StatusCode);

        using var scope2 = factory.Services.CreateScope();
        var stored = await scope2.ServiceProvider.GetRequiredService<AppDbContext>().Videos.FindAsync(videoId);
        Assert.Equal(VideoStatus.Rejected, stored!.Status);
    }

    private const string RejectionReason = "Audio inaudible after 05:00.";

    private static async Task<string?> StoredRejectionReasonAsync(WebApplicationFactory<Program> factory, int videoId)
    {
        using var scope = factory.Services.CreateScope();
        var stored = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Videos.FindAsync(videoId);
        return stored!.RejectionReason;
    }

    private static async Task RejectDirectlyAsync(WebApplicationFactory<Program> factory, int videoId)
    {
        using var scope = factory.Services.CreateScope();
        await new VideoService(scope.ServiceProvider.GetRequiredService<AppDbContext>()).RejectAsync(videoId, new VideoRejectRequest(RejectionReason));
    }

    [Fact]
    public async Task Reject_ForAdmin_ReturnsReason_AndApproveClearsIt()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var reject = await client.PostAsJsonAsync($"/api/videos/{videoId}/reject", new { reason = $"  {RejectionReason} " });

        Assert.Equal(HttpStatusCode.OK, reject.StatusCode);
        using (var json = JsonDocument.Parse(await reject.Content.ReadAsStringAsync()))
            Assert.Equal(RejectionReason, json.RootElement.GetProperty("rejectionReason").GetString());
        Assert.Equal(RejectionReason, await StoredRejectionReasonAsync(factory, videoId));
        Assert.Equal(RejectionReason, (await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}"))!.RejectionReason);

        var approve = await client.PostAsync($"/api/videos/{videoId}/approve", null);
        Assert.Null((await approve.Content.ReadFromJsonAsync<VideoResponse>())!.RejectionReason);
        Assert.Null(await StoredRejectionReasonAsync(factory, videoId));
    }

    public static TheoryData<string> InvalidRejectBodies =>
    [
        "{}",
        """{ "reason": "   " }""",
        $$"""{ "reason": "{{new string('a', VideoRejectRequest.ReasonMaxLength + 1)}}" }"""
    ];

    [Theory]
    [MemberData(nameof(InvalidRejectBodies))]
    public async Task Reject_WithInvalidReason_ReturnsBadRequestAndLeavesVideoUnchanged(string body)
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsync($"/api/videos/{videoId}/reject", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var video = (await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}"))!;
        Assert.Equal((VideoStatus.Approved, (string?)null), (video.Status, video.RejectionReason));
    }

    [Fact]
    public async Task Reject_WithoutBody_ReturnsUnsupportedMediaTypeAndLeavesVideoUnchanged()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsync($"/api/videos/{videoId}/reject", null);

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(VideoStatus.Approved, (await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}"))!.Status);
        Assert.Null(await StoredRejectionReasonAsync(factory, videoId));
    }

    [Fact]
    public async Task RejectedVideo_ShowsReasonToAuthor_HiddenFromOthers_ClearedOnApprove()
    {
        using var factory = AuthTestFactory.Create();
        int othersVideoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            othersVideoId = (await TestContent.AddVideoAsync(db, author: await TestAccounts.AddUserAsync(db, "alice"))).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        var ownVideoId = (await (await client.PostAsJsonAsync("/api/videos", CreateRequest(await SeedRoadmapAsync(factory)))).Content.ReadFromJsonAsync<VideoResponse>())!.Id;
        await RejectDirectlyAsync(factory, ownVideoId);
        await RejectDirectlyAsync(factory, othersVideoId);

        Assert.Equal(RejectionReason, (await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{ownVideoId}"))!.RejectionReason);
        var listed = Assert.Single((await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos"))!);
        Assert.Equal((ownVideoId, RejectionReason), (listed.Id, listed.RejectionReason));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{othersVideoId}")).StatusCode);

        using (var scope = factory.Services.CreateScope())
            await new VideoService(scope.ServiceProvider.GetRequiredService<AppDbContext>()).ApproveAsync(ownVideoId);
        Assert.Null((await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{ownVideoId}"))!.RejectionReason);
    }

    [Fact]
    public async Task ModerationAndReads_ForAdmin_CarryAuthorUsername()
    {
        using var factory = AuthTestFactory.Create();
        int videoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "alice");
            videoId = (await TestContent.AddVideoAsync(db, author: author, status: VideoStatus.Pending)).Id;
        }
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var pending = await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos/pending");
        Assert.Equal("alice", Assert.Single(pending!).AuthorUsername);
        var approve = await client.PostAsync($"/api/videos/{videoId}/approve", null);
        Assert.Equal("alice", (await approve.Content.ReadFromJsonAsync<VideoResponse>())!.AuthorUsername);
        Assert.Equal("alice", (await client.GetFromJsonAsync<VideoResponse>($"/api/videos/{videoId}"))!.AuthorUsername);
        Assert.Equal("alice", Assert.Single((await client.GetFromJsonAsync<List<VideoResponse>>("/api/videos"))!).AuthorUsername);
    }

    [Fact]
    public async Task Placement_ForAdmin_MovesVideoAndRejectsInvalidBody()
    {
        using var factory = AuthTestFactory.Create();
        var targetRoadmapId = await SeedRoadmapAsync(factory);
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var placed = await client.PutAsJsonAsync($"/api/videos/{videoId}/placement", new VideoPlacementRequest(targetRoadmapId, 4));

        Assert.Equal(HttpStatusCode.OK, placed.StatusCode);
        var video = (await placed.Content.ReadFromJsonAsync<VideoResponse>())!;
        Assert.Equal(targetRoadmapId, video.RoadmapId);
        Assert.Equal(4, video.Position);
        var invalid = await client.PutAsJsonAsync($"/api/videos/{videoId}/placement", new { position = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        var negative = await client.PutAsJsonAsync($"/api/videos/{videoId}/placement", new VideoPlacementRequest(targetRoadmapId, -1));
        Assert.Equal(HttpStatusCode.BadRequest, negative.StatusCode);
        var missing = await client.PutAsJsonAsync("/api/videos/999/placement", new VideoPlacementRequest(targetRoadmapId, 0));
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    private static async Task<int> SeedVideoAsync(WebApplicationFactory<Program> factory, bool deleted = false)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await TestContent.AddVideoAsync(db, deleted: deleted)).Id;
    }
}
