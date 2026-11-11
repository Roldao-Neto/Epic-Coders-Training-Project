using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class VideoServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    private static readonly Viewer Admin = new(null, true);

    private static VideoRequest Request(string title = "Two Sum solved", string url = "https://example.com/v/1", int seconds = 300) =>
        new(url, title, seconds);

    private static VideoCreateRequest CreateRequest(int roadmapId, string title = "Two Sum solved", string url = "https://example.com/v/1", int seconds = 300) =>
        new(url, title, seconds, roadmapId);

    [Fact]
    public async Task Create_ByUser_IsPendingWithAuthorAndAppendedPosition()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var roadmap = await AddRoadmapAsync(db);
        await AddVideoAsync(db, roadmap: roadmap, position: 4);
        await AddVideoAsync(db, roadmap: roadmap, position: 9, deleted: true);
        var service = new VideoService(db);

        var video = await service.CreateAsync(user.Id, CreateRequest(roadmap.Id, "  Two Sum  ", "  https://example.com/v/1 ", 90));
        var next = await service.CreateAsync(user.Id, CreateRequest(roadmap.Id));

        Assert.Equal("Two Sum", video.Title);
        Assert.Equal("https://example.com/v/1", video.Url);
        Assert.Equal(TimeSpan.FromSeconds(90), video.Duration);
        Assert.Equal(VideoStatus.Pending, video.Status);
        Assert.Equal(user.Id, video.Author!.Id);
        Assert.Equal(roadmap.Id, video.Roadmap!.Id);
        Assert.Equal(5, video.Position);
        Assert.Equal(6, next.Position);
        Assert.Empty(video.Likes);
        Assert.Null(video.DeletedWhen);
    }

    [Fact]
    public async Task Create_InEmptyRoadmap_StartsAtPositionZero()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var roadmap = await AddRoadmapAsync(db);

        var video = await new VideoService(db).CreateAsync(user.Id, CreateRequest(roadmap.Id));

        Assert.Equal(0, video.Position);
    }

    [Fact]
    public async Task Create_ByAdmin_IsApprovedWithAuthor()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var roadmap = await AddRoadmapAsync(db);

        var video = await new VideoService(db).CreateAsync(admin.Id, CreateRequest(roadmap.Id));

        Assert.Equal(VideoStatus.Approved, video.Status);
        Assert.Equal(admin.Id, video.Author!.Id);
    }

    [Fact]
    public async Task Create_ByBannedUser_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        user.VideoBannedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VideoService(db).CreateAsync(user.Id, CreateRequest(roadmap.Id)));
    }

    [Fact]
    public async Task Create_ByUnknownAccount_Throws()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VideoService(db).CreateAsync(999, CreateRequest(roadmap.Id)));
    }

    [Fact]
    public async Task Create_InDeletedOrMissingRoadmap_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var deleted = await AddRoadmapAsync(db, deleted: true);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(user.Id, CreateRequest(deleted.Id)));
        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(user.Id, CreateRequest(999)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankTitle_Throws(string title)
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).CreateAsync(admin.Id, CreateRequest(roadmap.Id, title)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("videos/one")]
    [InlineData("ftp://example.com/v")]
    public async Task Create_WithInvalidUrl_Throws(string url)
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).CreateAsync(admin.Id, CreateRequest(roadmap.Id, url: url)));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(86401)]
    public async Task Create_WithDurationOutOfRange_Throws(int seconds)
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).CreateAsync(admin.Id, CreateRequest(roadmap.Id, seconds: seconds)));
    }

    [Fact]
    public async Task List_ReturnsActiveVideosOrderedById()
    {
        await using var db = CreateDatabase();
        var service = new VideoService(db);
        var first = await AddVideoAsync(db, "First");
        var removed = await AddVideoAsync(db, "Removed");
        var last = await AddVideoAsync(db, "Last");
        await service.DeleteAsync(Admin, removed.Id);

        var videos = await service.ListAsync(Admin);

        Assert.Equal([first.Id, last.Id], videos.Select(video => video.Id));
    }

    [Fact]
    public async Task Get_Unknown_Throws()
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).GetAsync(Admin, 99));
    }

    [Fact]
    public async Task Get_Deleted_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddVideoAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).GetAsync(Admin, deleted.Id));
    }

    [Fact]
    public async Task Update_ByAuthor_ReplacesFieldsAndResetsToPending()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var service = new VideoService(db);

        foreach (var status in new[] { VideoStatus.Approved, VideoStatus.Rejected })
        {
            var video = await AddVideoAsync(db, author: author, status: status);

            var updated = await service.UpdateAsync(new Viewer(author.Id, false), video.Id, Request("Renamed", "http://example.com/v/2", 10));

            Assert.Equal("Renamed", updated.Title);
            Assert.Equal("http://example.com/v/2", updated.Url);
            Assert.Equal(TimeSpan.FromSeconds(10), updated.Duration);
            Assert.Equal(VideoStatus.Pending, updated.Status);
        }
    }

    [Fact]
    public async Task Update_ByOtherUser_Throws()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db, author: author);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VideoService(db).UpdateAsync(new Viewer(other.Id, false), video.Id, Request()));
    }

    [Fact]
    public async Task Update_OfPendingVideoByOtherUser_ThrowsNotFound()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db, author: author, status: VideoStatus.Pending);

        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).UpdateAsync(new Viewer(other.Id, false), video.Id, Request()));
    }

    [Theory]
    [InlineData(VideoStatus.Approved)]
    [InlineData(VideoStatus.Pending)]
    public async Task Update_ByAdmin_KeepsStatus(VideoStatus status)
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db, author: author, status: status);

        var updated = await new VideoService(db).UpdateAsync(Admin, video.Id, Request("Renamed"));

        Assert.Equal("Renamed", updated.Title);
        Assert.Equal(status, updated.Status);
    }

    [Fact]
    public async Task Update_WithInvalidUrl_Throws()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).UpdateAsync(Admin, video.Id, Request(url: "nope")));
    }

    [Fact]
    public async Task Update_Deleted_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddVideoAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).UpdateAsync(Admin, deleted.Id, Request()));
    }

    [Fact]
    public async Task Delete_SetsDeletedWhenAndKeepsLinkedQuestions()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db);
        var question = await AddQuestionAsync(db, video: video);

        await new VideoService(db).DeleteAsync(Admin, video.Id);

        Assert.NotNull((await db.Videos.SingleAsync()).DeletedWhen);
        Assert.Null((await db.Questions.SingleAsync(q => q.Id == question.Id)).DeletedWhen);
        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).DeleteAsync(Admin, video.Id));
    }

    [Fact]
    public async Task Delete_ByAuthorOrAdmin_Succeeds_ByOtherUser_Throws()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var own = await AddVideoAsync(db, author: author);
        var foreign = await AddVideoAsync(db, author: author);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(new Viewer(other.Id, false), foreign.Id));
        await service.DeleteAsync(new Viewer(author.Id, false), own.Id);
        await service.DeleteAsync(Admin, foreign.Id);

        Assert.All(await db.Videos.ToListAsync(), video => Assert.NotNull(video.DeletedWhen));
    }

    [Fact]
    public async Task Like_AddsThenSecondLikeRemoves()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new VideoService(db);

        var liked = await service.LikeAsync(new Viewer(user.Id, false), video.Id);
        var unliked = await service.LikeAsync(new Viewer(user.Id, false), video.Id);

        Assert.Equal(new ReactionResponse(1, 0, true, false), liked);
        Assert.Equal(new ReactionResponse(0, 0, false, false), unliked);
    }

    [Fact]
    public async Task Dislike_ReplacesLike()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db);
        var service = new VideoService(db);
        await service.LikeAsync(new Viewer(other.Id, false), video.Id);
        await service.LikeAsync(new Viewer(user.Id, false), video.Id);

        var state = await service.DislikeAsync(new Viewer(user.Id, false), video.Id);

        Assert.Equal(new ReactionResponse(1, 1, false, true), state);
    }

    [Fact]
    public async Task Like_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var video = await AddVideoAsync(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => new VideoService(db).LikeAsync(new Viewer(admin.Id, true), video.Id));
        await Assert.ThrowsAsync<ForbiddenException>(() => new VideoService(db).DislikeAsync(new Viewer(admin.Id, true), video.Id));
    }

    [Fact]
    public async Task Like_OfDeletedOrUnknownVideo_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var deleted = await AddVideoAsync(db, deleted: true);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.LikeAsync(new Viewer(user.Id, false), deleted.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DislikeAsync(new Viewer(user.Id, false), 999));
    }

    [Fact]
    public async Task ListQuestions_ReturnsOnlyActiveQuestionsLinkedToTheVideo()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db);
        var otherVideo = await AddVideoAsync(db, "Other");
        var first = await AddQuestionAsync(db, "First", video: video);
        await AddQuestionAsync(db, "Deleted", deleted: true, video: video);
        await AddQuestionAsync(db, "Elsewhere", video: otherVideo);
        await AddQuestionAsync(db, "Unlinked");
        var second = await AddQuestionAsync(db, "Second", video: video);

        var questions = await new VideoService(db).ListQuestionsAsync(Admin, video.Id);

        Assert.Equal([first.Id, second.Id], questions.Select(question => question.Id));
    }

    [Fact]
    public async Task ListQuestions_OfDeletedOrUnknownVideo_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddVideoAsync(db, deleted: true);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.ListQuestionsAsync(Admin, deleted.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.ListQuestionsAsync(Admin, 999));
    }

    [Fact]
    public async Task HiddenVideo_IsVisibleOnlyToAuthorAndAdmin()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var pending = await AddVideoAsync(db, "Pending", author: author, status: VideoStatus.Pending);
        var rejected = await AddVideoAsync(db, "Rejected", author: author, status: VideoStatus.Rejected);
        var approved = await AddVideoAsync(db, "Approved", author: author);
        var service = new VideoService(db);
        var authorViewer = new Viewer(author.Id, false);
        var otherViewer = new Viewer(other.Id, false);

        foreach (var video in new[] { pending, rejected })
        {
            Assert.Equal(video.Id, (await service.GetAsync(authorViewer, video.Id)).Id);
            Assert.Equal(video.Id, (await service.GetAsync(Admin, video.Id)).Id);
            await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(otherViewer, video.Id));
            await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(Viewer.Anonymous, video.Id));
            await Assert.ThrowsAsync<NotFoundException>(() => service.ListQuestionsAsync(otherViewer, video.Id));
            await Assert.ThrowsAsync<NotFoundException>(() => service.LikeAsync(otherViewer, video.Id));
            await Assert.ThrowsAsync<NotFoundException>(() => service.DislikeAsync(otherViewer, video.Id));
            Assert.Empty(await service.ListQuestionsAsync(authorViewer, video.Id));
        }

        Assert.Equal([approved.Id], (await service.ListAsync(otherViewer)).Select(video => video.Id));
        Assert.Equal([pending.Id, rejected.Id, approved.Id], (await service.ListAsync(authorViewer)).Select(video => video.Id));
        Assert.Equal(3, (await service.ListAsync(Admin)).Count);
    }

    [Fact]
    public async Task Place_MovesBetweenRoadmapsAndKeepsStatus()
    {
        await using var db = CreateDatabase();
        var first = await AddRoadmapAsync(db, "First");
        var second = await AddRoadmapAsync(db, "Second");
        var video = await AddVideoAsync(db, roadmap: first, status: VideoStatus.Pending);

        var placed = await new VideoService(db).PlaceAsync(video.Id, new VideoPlacementRequest(second.Id, 5));

        Assert.Equal(second.Id, placed.Roadmap!.Id);
        Assert.Equal(5, placed.Position);
        Assert.Equal(VideoStatus.Pending, placed.Status);
    }

    [Fact]
    public async Task Place_ReordersInsideSameRoadmap()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);
        var video = await AddVideoAsync(db, roadmap: roadmap, status: VideoStatus.Rejected, position: 1);

        var placed = await new VideoService(db).PlaceAsync(video.Id, new VideoPlacementRequest(roadmap.Id, 0));

        Assert.Equal(roadmap.Id, placed.Roadmap!.Id);
        Assert.Equal(0, placed.Position);
        Assert.Equal(VideoStatus.Rejected, placed.Status);
    }

    [Fact]
    public async Task Place_WithDeletedOrMissingRoadmapOrVideo_ThrowsNotFound()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);
        var deletedRoadmap = await AddRoadmapAsync(db, "Gone", deleted: true);
        var video = await AddVideoAsync(db, roadmap: roadmap);
        var deletedVideo = await AddVideoAsync(db, deleted: true);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.PlaceAsync(video.Id, new VideoPlacementRequest(deletedRoadmap.Id, 0)));
        await Assert.ThrowsAsync<NotFoundException>(() => service.PlaceAsync(video.Id, new VideoPlacementRequest(999, 0)));
        await Assert.ThrowsAsync<NotFoundException>(() => service.PlaceAsync(deletedVideo.Id, new VideoPlacementRequest(roadmap.Id, 0)));
    }

    [Fact]
    public async Task Response_ExposesAuthorRoadmapPositionAndStatus()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var roadmap = await AddRoadmapAsync(db);
        var video = await AddVideoAsync(db, author: author, roadmap: roadmap, status: VideoStatus.Pending, position: 3);

        var response = VideoResponse.From(await new VideoService(db).GetAsync(Admin, video.Id));

        Assert.Equal(author.Id, response.AuthorId);
        Assert.Equal(roadmap.Id, response.RoadmapId);
        Assert.Equal(3, response.Position);
        Assert.Equal(VideoStatus.Pending, response.Status);
    }

    [Fact]
    public async Task ListPending_ReturnsOnlyPendingNotDeleted()
    {
        await using var db = CreateDatabase();
        var pending = await AddVideoAsync(db, status: VideoStatus.Pending);
        await AddVideoAsync(db, status: VideoStatus.Pending, deleted: true);
        await AddVideoAsync(db, status: VideoStatus.Rejected);
        await AddVideoAsync(db);

        var list = await new VideoService(db).ListPendingAsync();

        Assert.Equal([pending.Id], list.Select(video => video.Id));
    }

    [Fact]
    public async Task Approve_MakesPendingVideoVisibleToOthers_AndDoubleApproveThrows()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db, author: author, status: VideoStatus.Pending);
        var service = new VideoService(db);
        var otherViewer = new Viewer(other.Id, false);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(otherViewer, video.Id));

        var approved = await service.ApproveAsync(video.Id);

        Assert.Equal(VideoStatus.Approved, approved.Status);
        Assert.Equal(video.Id, (await service.GetAsync(otherViewer, video.Id)).Id);
        await Assert.ThrowsAsync<ConflictException>(() => service.ApproveAsync(video.Id));
    }

    [Fact]
    public async Task Reject_HidesApprovedVideo_AndDoubleRejectThrows()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db, author: author);
        var service = new VideoService(db);

        var rejected = await service.RejectAsync(video.Id, new VideoRejectRequest("Audio inaudible."));

        Assert.Equal(VideoStatus.Rejected, rejected.Status);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(new Viewer(other.Id, false), video.Id));
        await Assert.ThrowsAsync<ConflictException>(() => service.RejectAsync(video.Id, new VideoRejectRequest("Audio inaudible.")));
    }

    [Fact]
    public async Task ApproveAndReject_OfDeletedOrMissingVideo_Throw()
    {
        await using var db = CreateDatabase();
        var deleted = await AddVideoAsync(db, status: VideoStatus.Pending, deleted: true);
        var service = new VideoService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.ApproveAsync(deleted.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.RejectAsync(deleted.Id, new VideoRejectRequest("Audio inaudible.")));
        await Assert.ThrowsAsync<NotFoundException>(() => service.ApproveAsync(999));
    }

    private const string RejectionReason = "Audio inaudible after 05:00.";

    private static VideoRejectRequest RejectRequest(string reason = RejectionReason) => new(reason);

    private async Task<Video> LoadVideoAsync(int videoId)
    {
        await using var db = CreateDatabase();
        return await db.Videos.AsNoTracking().SingleAsync(video => video.Id == videoId);
    }

    [Fact]
    public async Task Reject_StoresTrimmedReason_AndResponseReturnsIt()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: VideoStatus.Pending);

        var rejected = await new VideoService(db).RejectAsync(video.Id, RejectRequest($"  {RejectionReason}  "));

        Assert.Equal(RejectionReason, VideoResponse.From(rejected).RejectionReason);
        var stored = await LoadVideoAsync(video.Id);
        Assert.Equal(VideoStatus.Rejected, stored.Status);
        Assert.Equal(RejectionReason, stored.RejectionReason);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task Reject_WithBlankReason_ThrowsAndLeavesVideoUnchanged(string? reason)
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: VideoStatus.Pending);

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).RejectAsync(video.Id, RejectRequest(reason!)));

        var stored = await LoadVideoAsync(video.Id);
        Assert.Equal(VideoStatus.Pending, stored.Status);
        Assert.Null(stored.RejectionReason);
    }

    [Fact]
    public async Task Reject_ReasonLength_AcceptsMaxAndRejectsOneMore()
    {
        await using var db = CreateDatabase();
        var tooLong = await AddVideoAsync(db, status: VideoStatus.Pending);
        var atMax = await AddVideoAsync(db, status: VideoStatus.Pending);
        var service = new VideoService(db);
        var maxReason = new string('a', VideoRejectRequest.ReasonMaxLength);

        await Assert.ThrowsAsync<InvalidInputException>(() => service.RejectAsync(tooLong.Id, RejectRequest(maxReason + "a")));
        await service.RejectAsync(atMax.Id, RejectRequest(maxReason));

        var unchanged = await LoadVideoAsync(tooLong.Id);
        Assert.Equal(VideoStatus.Pending, unchanged.Status);
        Assert.Null(unchanged.RejectionReason);
        Assert.Equal(maxReason, (await LoadVideoAsync(atMax.Id)).RejectionReason);
    }

    [Fact]
    public async Task Reject_BlankReasonOnMissingVideo_ThrowsInvalidInputBeforeLookup()
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(() => new VideoService(db).RejectAsync(999, RejectRequest(" ")));
        await Assert.ThrowsAsync<NotFoundException>(() => new VideoService(db).RejectAsync(999, RejectRequest()));
    }

    [Fact]
    public async Task DoubleReject_ThrowsConflict_AndKeepsFirstReason()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: VideoStatus.Pending);
        var service = new VideoService(db);
        await service.RejectAsync(video.Id, RejectRequest());

        await Assert.ThrowsAsync<ConflictException>(() => service.RejectAsync(video.Id, RejectRequest("Another reason.")));

        Assert.Equal(RejectionReason, (await LoadVideoAsync(video.Id)).RejectionReason);
    }

    [Fact]
    public async Task Approve_OfRejectedVideo_ClearsReason()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: VideoStatus.Pending);
        var service = new VideoService(db);
        await service.RejectAsync(video.Id, RejectRequest());

        var approved = await service.ApproveAsync(video.Id);

        Assert.Null(VideoResponse.From(approved).RejectionReason);
        var stored = await LoadVideoAsync(video.Id);
        Assert.Equal(VideoStatus.Approved, stored.Status);
        Assert.Null(stored.RejectionReason);
    }

    [Fact]
    public async Task Update_OfRejectedVideoByAuthor_ResetsToPendingAndClearsReason()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db, author: author, status: VideoStatus.Pending);
        var service = new VideoService(db);
        await service.RejectAsync(video.Id, RejectRequest());

        await service.UpdateAsync(new Viewer(author.Id, false), video.Id, Request("Re-recorded"));

        var stored = await LoadVideoAsync(video.Id);
        Assert.Equal(VideoStatus.Pending, stored.Status);
        Assert.Null(stored.RejectionReason);
    }

    [Fact]
    public async Task UpdateByAdminAndPlacement_OfRejectedVideo_KeepStatusAndReason()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);
        var video = await AddVideoAsync(db, roadmap: roadmap, status: VideoStatus.Pending);
        var service = new VideoService(db);
        await service.RejectAsync(video.Id, RejectRequest());

        await service.UpdateAsync(Admin, video.Id, Request("Renamed by admin"));
        var afterEdit = await LoadVideoAsync(video.Id);
        await service.PlaceAsync(video.Id, new VideoPlacementRequest(roadmap.Id, 7));
        var afterPlacement = await LoadVideoAsync(video.Id);

        Assert.Equal((VideoStatus.Rejected, RejectionReason), (afterEdit.Status, afterEdit.RejectionReason));
        Assert.Equal((VideoStatus.Rejected, RejectionReason, 7), (afterPlacement.Status, afterPlacement.RejectionReason, afterPlacement.Position));
    }

    [Theory]
    [InlineData(VideoStatus.Pending)]
    [InlineData(VideoStatus.Approved)]
    public async Task Response_OfNonRejectedVideo_HasNullReason(VideoStatus status)
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: status);

        var response = VideoResponse.From(await new VideoService(db).GetAsync(Admin, video.Id));

        Assert.Null(response.RejectionReason);
    }

    [Fact]
    public async Task GetAndList_AuthorUsername_IsAuthorsUsernameForAnyAccountAndNullWithoutAuthor()
    {
        var expected = await SeedVideoPerAuthorKindAsync();

        foreach (var (videoId, username) in expected)
        {
            await using var db = CreateDatabase();
            var response = VideoResponse.From(await new VideoService(db).GetAsync(Admin, videoId));
            Assert.Equal(username, response.AuthorUsername);
        }
        await using var listDb = CreateDatabase();
        var listed = (await new VideoService(listDb).ListAsync(Admin)).Select(VideoResponse.From).ToList();
        Assert.Equal(expected, listed.Select(video => (video.Id, video.AuthorUsername)));
        Assert.Null(listed.Last().AuthorId);
    }

    private async Task<List<(int VideoId, string? Username)>> SeedVideoPerAuthorKindAsync()
    {
        await using var seed = CreateDatabase();
        var (user, admin, deactivated) = await AddAuthorOfEachKindAsync(seed);
        return
        [
            ((await AddVideoAsync(seed, author: user)).Id, "author-user"),
            ((await AddVideoAsync(seed, author: admin)).Id, "author-admin"),
            ((await AddVideoAsync(seed, author: deactivated)).Id, "author-gone"),
            ((await AddVideoAsync(seed)).Id, null)
        ];
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
