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

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
