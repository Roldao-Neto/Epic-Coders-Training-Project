using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class RoadmapServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    private static readonly Viewer Member = new(900, false);
    private static readonly Viewer Admin = new(901, true);

    private static RoadmapRequest Request(string title = "Graphs", bool isOpenAccess = false, int? parentId = null, int position = 0) => new(title, isOpenAccess, parentId, position);

    [Fact]
    public async Task Create_StoresTrimmedTitleAndFlagWithNoVideos()
    {
        await using var db = CreateDatabase();

        var roadmap = await new RoadmapService(db).CreateAsync(Request("  Graphs  ", true));

        Assert.Equal("Graphs", roadmap.Title);
        Assert.True(roadmap.IsOpenAccess);
        Assert.Empty(roadmap.Videos);
        Assert.Null(roadmap.DeletedWhen);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankTitle_Throws(string title)
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(() => new RoadmapService(db).CreateAsync(Request(title)));
    }

    [Fact]
    public async Task List_ReturnsActiveRoadmapsOrderedById()
    {
        await using var db = CreateDatabase();
        var first = await AddRoadmapAsync(db, "First");
        await AddRoadmapAsync(db, "Gone", deleted: true);
        var third = await AddRoadmapAsync(db, "Third");

        var roadmaps = await new RoadmapService(db).ListAsync(Member);

        Assert.Equal([first.Id, third.Id], roadmaps.Select(roadmap => roadmap.Id));
    }

    [Fact]
    public async Task Get_ReturnsRoadmap()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);

        var found = await new RoadmapService(db).GetAsync(roadmap.Id, Member);

        Assert.Equal("Graphs", found.Title);
    }

    [Fact]
    public async Task Get_WithMissingOrDeletedRoadmap_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddRoadmapAsync(db, deleted: true);
        var service = new RoadmapService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(deleted.Id, Member));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(999, Member));
    }

    [Fact]
    public async Task Update_ReplacesFields()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);

        var updated = await new RoadmapService(db).UpdateAsync(roadmap.Id, Request(" DP ", true));

        Assert.Equal("DP", updated.Title);
        Assert.True(updated.IsOpenAccess);
    }

    [Fact]
    public async Task Update_WithBlankTitle_Throws()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new RoadmapService(db).UpdateAsync(roadmap.Id, Request(" ")));
    }

    [Fact]
    public async Task Update_WithDeletedRoadmap_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddRoadmapAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new RoadmapService(db).UpdateAsync(deleted.Id, Request()));
    }

    [Fact]
    public async Task Delete_SetsDeletedWhenAndHidesRoadmap()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);
        var service = new RoadmapService(db);

        await service.DeleteAsync(roadmap.Id);

        Assert.NotNull((await db.Roadmaps.SingleAsync()).DeletedWhen);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(roadmap.Id, Member));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteAsync(roadmap.Id));
    }

    [Fact]
    public async Task Create_WithParent_NestsUnderParent()
    {
        await using var db = CreateDatabase();
        var parent = await AddRoadmapAsync(db, "Parent");
        var service = new RoadmapService(db);

        var child = await service.CreateAsync(Request("Child", parentId: parent.Id));

        Assert.Equal(parent.Id, child.Father!.Id);
        var loaded = await service.GetAsync(parent.Id, Member);
        Assert.Equal(child.Id, Assert.Single(RoadmapResponse.From(loaded, Member).Children).Id);
    }

    [Fact]
    public async Task Create_WithMissingOrDeletedParent_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddRoadmapAsync(db, deleted: true);
        var service = new RoadmapService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(Request(parentId: 999)));
        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(Request(parentId: deleted.Id)));
    }

    [Fact]
    public async Task List_ReturnsRootRoadmapsOnly()
    {
        await using var db = CreateDatabase();
        var root = await AddRoadmapAsync(db, "Root");
        await AddRoadmapAsync(db, "Child", parent: root);

        var roadmaps = await new RoadmapService(db).ListAsync(Member);

        Assert.Equal(root.Id, Assert.Single(roadmaps).Id);
    }

    [Fact]
    public async Task Update_CanMoveAndDetachFromParent()
    {
        await using var db = CreateDatabase();
        var parent = await AddRoadmapAsync(db, "Parent");
        var child = await AddRoadmapAsync(db, "Child");
        var service = new RoadmapService(db);

        var moved = await service.UpdateAsync(child.Id, Request("Child", parentId: parent.Id));
        Assert.Equal(parent.Id, moved.Father!.Id);

        var detached = await service.UpdateAsync(child.Id, Request("Child"));
        Assert.Null(detached.Father);
    }

    [Fact]
    public async Task Update_WithSelfOrDescendantAsParent_Throws()
    {
        await using var db = CreateDatabase();
        var root = await AddRoadmapAsync(db, "Root");
        var child = await AddRoadmapAsync(db, "Child", parent: root);
        var grandchild = await AddRoadmapAsync(db, "Grandchild", parent: child);
        var service = new RoadmapService(db);

        await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(root.Id, Request("Root", parentId: root.Id)));
        await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(root.Id, Request("Root", parentId: grandchild.Id)));
    }

    [Fact]
    public async Task Delete_WithActiveChildren_Throws()
    {
        await using var db = CreateDatabase();
        var parent = await AddRoadmapAsync(db, "Parent");
        await AddRoadmapAsync(db, "Child", parent: parent);

        await Assert.ThrowsAsync<ConflictException>(() => new RoadmapService(db).DeleteAsync(parent.Id));
    }

    [Fact]
    public async Task DeletedChildren_AreHiddenAndDoNotBlockDelete()
    {
        await using var db = CreateDatabase();
        var parent = await AddRoadmapAsync(db, "Parent");
        await AddRoadmapAsync(db, "Gone", deleted: true, parent: parent);
        var service = new RoadmapService(db);

        Assert.Empty(RoadmapResponse.From(await service.GetAsync(parent.Id, Member), Member).Children);
        await service.DeleteAsync(parent.Id);
    }

    [Fact]
    public async Task Reads_WithoutSession_HideClosedRoadmaps()
    {
        await using var db = CreateDatabase();
        var open = await AddRoadmapAsync(db, "Open", isOpenAccess: true);
        var closed = await AddRoadmapAsync(db, "Closed");
        await AddRoadmapAsync(db, "Closed child", parent: open);
        await AddRoadmapAsync(db, "Open child", isOpenAccess: true, parent: open);
        var service = new RoadmapService(db);

        var list = await service.ListAsync(Viewer.Anonymous);
        var fetched = RoadmapResponse.From(await service.GetAsync(open.Id, Viewer.Anonymous), Viewer.Anonymous);

        Assert.Equal(open.Id, Assert.Single(list).Id);
        Assert.Equal("Open child", Assert.Single(fetched.Children).Title);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(closed.Id, Viewer.Anonymous));
    }

    [Fact]
    public async Task Reads_WithSession_ShowClosedRoadmaps()
    {
        await using var db = CreateDatabase();
        var open = await AddRoadmapAsync(db, "Open", isOpenAccess: true);
        var closed = await AddRoadmapAsync(db, "Closed");
        await AddRoadmapAsync(db, "Closed child", parent: open);
        var service = new RoadmapService(db);

        Assert.Equal([open.Id, closed.Id], (await service.ListAsync(Member)).Select(roadmap => roadmap.Id));
        Assert.Single(RoadmapResponse.From(await service.GetAsync(open.Id, Member), Member).Children);
        Assert.Equal(closed.Id, (await service.GetAsync(closed.Id, Member)).Id);
    }

    [Fact]
    public async Task Response_HidesDeletedVideos()
    {
        await using var db = CreateDatabase();
        var roadmap = await AddRoadmapAsync(db);
        await AddVideoAsync(db, roadmap: roadmap, deleted: true);
        var kept = await AddVideoAsync(db, "Kept", roadmap: roadmap);
        var service = new RoadmapService(db);

        var response = RoadmapResponse.From(await service.GetAsync(roadmap.Id, Member), Member);

        Assert.Equal(kept.Id, Assert.Single(response.Videos).Id);
    }

    [Fact]
    public async Task Update_AndCreate_StorePosition()
    {
        await using var db = CreateDatabase();
        var service = new RoadmapService(db);

        var created = await service.CreateAsync(Request(position: 3));
        var updated = await service.UpdateAsync(created.Id, Request(position: 7));

        Assert.Equal(7, updated.Position);
    }

    [Fact]
    public async Task List_OrdersByPositionThenId()
    {
        await using var db = CreateDatabase();
        var late = await AddRoadmapAsync(db, "Late", position: 5);
        var tieFirst = await AddRoadmapAsync(db, "TieFirst", position: 1);
        var tieSecond = await AddRoadmapAsync(db, "TieSecond", position: 1);

        var roadmaps = await new RoadmapService(db).ListAsync(Member);

        Assert.Equal([tieFirst.Id, tieSecond.Id, late.Id], roadmaps.Select(roadmap => roadmap.Id));
    }

    [Fact]
    public async Task Response_OrdersChildrenAndVideosByPositionThenId()
    {
        await using var db = CreateDatabase();
        var parent = await AddRoadmapAsync(db, "Parent");
        var lateChild = await AddRoadmapAsync(db, "Late", parent: parent, position: 4);
        var earlyChild = await AddRoadmapAsync(db, "Early", parent: parent, position: 0);
        var lateVideo = await AddVideoAsync(db, "Late", roadmap: parent, position: 2);
        var tieFirst = await AddVideoAsync(db, "TieFirst", roadmap: parent, position: 1);
        var tieSecond = await AddVideoAsync(db, "TieSecond", roadmap: parent, position: 1);

        var response = RoadmapResponse.From(await new RoadmapService(db).GetAsync(parent.Id, Member), Member);

        Assert.Equal([earlyChild.Id, lateChild.Id], response.Children.Select(child => child.Id));
        Assert.Equal([tieFirst.Id, tieSecond.Id, lateVideo.Id], response.Videos.Select(video => video.Id));
        Assert.Equal(4, response.Children[1].Position);
    }

    [Fact]
    public async Task Response_PendingVideo_IsHiddenFromOthersAndAnonymous_ShownToAuthorAndAdmin()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "author");
        var roadmap = await AddRoadmapAsync(db, isOpenAccess: true);
        var pending = await AddVideoAsync(db, "Pending", author: author, roadmap: roadmap, status: VideoStatus.Pending);
        await AddVideoAsync(db, "Approved", roadmap: roadmap);
        var service = new RoadmapService(db);
        var authorViewer = new Viewer(author.Id, false);

        Assert.DoesNotContain(pending.Id, await VideoIdsAsync(service, roadmap.Id, Member));
        Assert.DoesNotContain(pending.Id, await VideoIdsAsync(service, roadmap.Id, Viewer.Anonymous));
        Assert.Contains(pending.Id, await VideoIdsAsync(service, roadmap.Id, authorViewer));
        var adminVideo = Assert.Single(await VideosAsync(service, roadmap.Id, Admin), video => video.Id == pending.Id);
        Assert.Equal(VideoStatus.Pending, adminVideo.Status);
        Assert.Equal(author.Id, adminVideo.AuthorId);
    }

    [Fact]
    public async Task Response_RejectedVideo_ShowsReasonToAuthorAndAdmin_ApprovedHasNull()
    {
        int roadmapId, rejectedId, approvedId, authorId;
        const string reason = "Audio inaudible.";
        await using (var seed = CreateDatabase())
        {
            var author = await AddUserAsync(seed, "author");
            var roadmap = await AddRoadmapAsync(seed);
            var rejected = await AddVideoAsync(seed, "Rejected", author: author, roadmap: roadmap, status: VideoStatus.Pending);
            approvedId = (await AddVideoAsync(seed, "Approved", author: author, roadmap: roadmap)).Id;
            await new VideoService(seed).RejectAsync(rejected.Id, new VideoRejectRequest(reason));
            (roadmapId, rejectedId, authorId) = (roadmap.Id, rejected.Id, author.Id);
        }

        foreach (var viewer in new[] { new Viewer(authorId, false), Admin })
        {
            await using var db = CreateDatabase();
            var videos = await VideosAsync(new RoadmapService(db), roadmapId, viewer);
            Assert.Equal(reason, videos.Single(video => video.Id == rejectedId).RejectionReason);
            Assert.Null(videos.Single(video => video.Id == approvedId).RejectionReason);
        }
    }

    [Fact]
    public async Task Delete_WithActiveVideos_Throws_ButDeletedVideosDoNotBlock()
    {
        await using var db = CreateDatabase();
        var blocked = await AddRoadmapAsync(db, "Blocked");
        await AddVideoAsync(db, roadmap: blocked, status: VideoStatus.Rejected);
        var free = await AddRoadmapAsync(db, "Free");
        await AddVideoAsync(db, roadmap: free, deleted: true);
        var service = new RoadmapService(db);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(blocked.Id));
        await service.DeleteAsync(free.Id);
    }

    private static async Task<IReadOnlyList<RoadmapVideoResponse>> VideosAsync(RoadmapService service, int roadmapId, Viewer viewer) =>
        RoadmapResponse.From(await service.GetAsync(roadmapId, viewer), viewer).Videos;

    private static async Task<IEnumerable<int>> VideoIdsAsync(RoadmapService service, int roadmapId, Viewer viewer) =>
        (await VideosAsync(service, roadmapId, viewer)).Select(video => video.Id);

    [Theory]
    [MemberData(nameof(AuthorUsernameViewers))]
    public async Task GetAndList_VideoAuthorUsername_IsAuthorsUsernameForAnyAccountAndNullWithoutAuthor(string viewerName)
    {
        var viewer = AuthorUsernameViewerByName[viewerName];
        int roadmapId;
        List<(int VideoId, string? Username)> expected;
        await using (var seed = CreateDatabase())
        {
            var (user, admin, deactivated) = await AddAuthorOfEachKindAsync(seed);
            var roadmap = await AddRoadmapAsync(seed, isOpenAccess: true);
            roadmapId = roadmap.Id;
            expected =
            [
                ((await AddVideoAsync(seed, author: user, roadmap: roadmap, position: 0)).Id, "author-user"),
                ((await AddVideoAsync(seed, author: admin, roadmap: roadmap, position: 1)).Id, "author-admin"),
                ((await AddVideoAsync(seed, author: deactivated, roadmap: roadmap, position: 2)).Id, "author-gone"),
                ((await AddVideoAsync(seed, roadmap: roadmap, position: 3)).Id, null)
            ];
        }

        await using (var getDb = CreateDatabase())
        {
            var videos = await VideosAsync(new RoadmapService(getDb), roadmapId, viewer);
            Assert.Equal(expected, videos.Select(video => (video.Id, video.AuthorUsername)));
        }
        await using var listDb = CreateDatabase();
        var listed = (await new RoadmapService(listDb).ListAsync(viewer)).Select(roadmap => RoadmapResponse.From(roadmap, viewer)).Single();
        Assert.Equal(expected, listed.Videos.Select(video => (video.Id, video.AuthorUsername)));
    }

    private static readonly Dictionary<string, Viewer> AuthorUsernameViewerByName = new()
    {
        ["member"] = Member,
        ["admin"] = Admin,
        ["anonymous"] = Viewer.Anonymous
    };

    public static TheoryData<string> AuthorUsernameViewers => [.. AuthorUsernameViewerByName.Keys];

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
