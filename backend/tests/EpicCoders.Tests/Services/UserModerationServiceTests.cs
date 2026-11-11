using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class UserModerationServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Ban_SetsTimestamp_AndReBanKeepsTheFirstOne()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var service = new UserModerationService(db);

        await service.BanFromVideosAsync(user.Id);
        var firstBan = user.VideoBannedWhen;
        await service.BanFromVideosAsync(user.Id);

        Assert.NotNull(firstBan);
        Assert.Equal(firstBan, user.VideoBannedWhen);
        Assert.True(UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id)).IsBannedFromVideos);
    }

    [Fact]
    public async Task Unban_ClearsTimestamp_AndIsIdempotent()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var service = new UserModerationService(db);
        await service.BanFromVideosAsync(user.Id);

        await service.UnbanFromVideosAsync(user.Id);
        await service.UnbanFromVideosAsync(user.Id);

        Assert.Null(user.VideoBannedWhen);
        Assert.False(UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id)).IsBannedFromVideos);
    }

    [Fact]
    public async Task BanAndUnban_ForAdminDeactivatedOrMissing_ThrowNotFound()
    {
        await using var db = CreateDatabase();
        var deactivated = await AddUserAsync(db, "gone");
        deactivated.DeletedWhen = DateTime.UtcNow;
        var admin = await AddAdminAsync(db, "boss");
        await db.SaveChangesAsync();
        var service = new UserModerationService(db);

        foreach (var id in new[] { admin.Id, deactivated.Id, 999 })
        {
            await Assert.ThrowsAsync<NotFoundException>(() => service.BanFromVideosAsync(id));
            await Assert.ThrowsAsync<NotFoundException>(() => service.UnbanFromVideosAsync(id));
        }
    }

    [Fact]
    public async Task BannedUser_CanStillDoEverythingExceptCreateVideos()
    {
        await using var db = CreateDatabase();
        var banned = await AddUserAsync(db, "alice");
        var manager = await AddUserAsync(db, "bob");
        var roadmap = await AddRoadmapAsync(db);
        var video = await AddVideoAsync(db, roadmap: roadmap);
        var question = await AddQuestionAsync(db);
        var group = await new StudyGroupService(db).CreateAsync(manager.Id, "Alpha");
        await new UserModerationService(db).BanFromVideosAsync(banned.Id);
        var viewer = ViewerOf(banned);

        await new CommentService(db).CreateAsync(viewer, video.Id, "nice");
        await new VideoService(db).LikeAsync(viewer, video.Id);
        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(banned.Id, question.Id, Verdict.Accepted);
        await new QuestionService(db, TestLimits.Default).CreateAsync(banned.Id, new QuestionRequest("Mine", false, "questions/mine.md", null));
        await new StudyGroupService(db).JoinAsync(banned.Id, group.Id);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new VideoService(db).CreateAsync(banned.Id, new VideoCreateRequest("https://example.com/v", "Video", 60, roadmap.Id)));
    }

    [Fact]
    public async Task ListVideoBanned_WithNoBans_IsEmpty()
    {
        await using (var db = CreateDatabase())
            await AddUserAsync(db, "alice");

        await using var readDb = CreateDatabase();
        Assert.Empty(await new UserModerationService(readDb).ListVideoBannedAsync());
    }

    [Fact]
    public async Task ListVideoBanned_ListsOnlyBannedActiveUsers_WithStoredBanTime()
    {
        int bannedId;
        DateTime bannedWhen;
        await using (var db = CreateDatabase())
        {
            var service = new UserModerationService(db);
            var banned = await AddUserAsync(db, "banned");
            var unbanned = await AddUserAsync(db, "unbanned");
            var deactivated = await AddUserAsync(db, "gone");
            await AddUserAsync(db, "never");
            await service.BanFromVideosAsync(banned.Id);
            await service.BanFromVideosAsync(unbanned.Id);
            await service.UnbanFromVideosAsync(unbanned.Id);
            await service.BanFromVideosAsync(deactivated.Id);
            deactivated.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
            bannedId = banned.Id;
            bannedWhen = banned.VideoBannedWhen!.Value;
        }

        await using var readDb = CreateDatabase();
        var listed = Assert.Single(await new UserModerationService(readDb).ListVideoBannedAsync());
        var response = VideoBannedUserResponse.From(listed);
        Assert.Equal(new VideoBannedUserResponse(bannedId, "banned", bannedWhen), response);
    }

    [Fact]
    public async Task ListVideoBanned_OrdersMostRecentBanFirst_ThenById()
    {
        var older = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var newer = older.AddDays(1);
        int[] expectedOrder;
        await using (var db = CreateDatabase())
        {
            var first = await AddUserAsync(db, "first");
            var second = await AddUserAsync(db, "second");
            var third = await AddUserAsync(db, "third");
            first.VideoBannedWhen = older;
            second.VideoBannedWhen = newer;
            third.VideoBannedWhen = older;
            await db.SaveChangesAsync();
            expectedOrder = [second.Id, first.Id, third.Id];
        }

        await using var readDb = CreateDatabase();
        var listed = await new UserModerationService(readDb).ListVideoBannedAsync();
        Assert.Equal(expectedOrder, listed.Select(user => user.Id));
    }

    [Fact]
    public async Task ListVideoBanned_AfterUnban_ExcludesTheUser()
    {
        await using (var db = CreateDatabase())
        {
            var service = new UserModerationService(db);
            var user = await AddUserAsync(db, "alice");
            await service.BanFromVideosAsync(user.Id);
            await service.UnbanFromVideosAsync(user.Id);
        }

        await using var readDb = CreateDatabase();
        Assert.Empty(await new UserModerationService(readDb).ListVideoBannedAsync());
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
