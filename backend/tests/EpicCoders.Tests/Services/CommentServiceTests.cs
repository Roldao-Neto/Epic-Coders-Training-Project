using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class CommentServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Create_StoresTrimmedTextAuthorAndUtcDate()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var before = DateTime.UtcNow;

        var comment = await new CommentService(db).CreateAsync(ViewerOf(user), video.Id, "  nice  ");

        Assert.Equal("nice", comment.Text);
        Assert.Equal(user.Id, comment.Author.Id);
        Assert.InRange(comment.Date, before, DateTime.UtcNow);
        Assert.Null(comment.DeletedWhen);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankText_Throws(string text)
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);

        await Assert.ThrowsAsync<InvalidInputException>(() => new CommentService(db).CreateAsync(ViewerOf(user), video.Id, text));
    }

    [Fact]
    public async Task CreateAndReply_AsAdmin_SetAuthorUsername()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);

        var top = await service.CreateAsync(ViewerOf(admin), video.Id, "hi");
        var reply = await service.ReplyAsync(ViewerOf(admin), top.Id, "again");

        Assert.Equal(admin.Id, top.Author.Id);
        var root = Assert.Single(await service.ListThreadAsync(Viewer.Anonymous, video.Id));
        Assert.Equal("root", root.AuthorUsername);
        Assert.Equal(reply.Id, Assert.Single(root.Replies).Id);
        Assert.Equal("root", root.Replies[0].AuthorUsername);
    }

    [Fact]
    public async Task Create_OnPendingVideo_OnlyAuthorOrAdminCanSee()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var admin = await AddAdminAsync(db, "root");
        var video = await AddVideoAsync(db, author: author, status: VideoStatus.Pending);
        var service = new CommentService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(ViewerOf(other), video.Id, "hi"));
        var own = await service.CreateAsync(ViewerOf(author), video.Id, "mine");
        await service.CreateAsync(ViewerOf(admin), video.Id, "admin");

        await Assert.ThrowsAsync<NotFoundException>(() => service.ListThreadAsync(ViewerOf(other), video.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(ViewerOf(other), own.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.ReplyAsync(ViewerOf(other), own.Id, "hi"));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteAsync(ViewerOf(other), own.Id));
        Assert.Equal(2, (await service.ListThreadAsync(ViewerOf(author), video.Id)).Count);
    }

    [Fact]
    public async Task Delete_ByAdmin_RemovesOtherUsersCommentFromThreadText()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var admin = await AddAdminAsync(db, "root");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var comment = await service.CreateAsync(ViewerOf(author), video.Id, "rude");

        await service.DeleteAsync(ViewerOf(admin), comment.Id);

        var shown = Assert.Single(await service.ListThreadAsync(Viewer.Anonymous, video.Id));
        Assert.True(shown.IsDeleted);
        Assert.Equal(CommentResponse.RemovedText, shown.Text);
    }

    [Fact]
    public async Task Create_OnDeletedOrUnknownVideo_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var deleted = await AddVideoAsync(db, deleted: true);
        var service = new CommentService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(ViewerOf(user), deleted.Id, "hi"));
        await Assert.ThrowsAsync<NotFoundException>(() => service.CreateAsync(ViewerOf(user), 999, "hi"));
    }

    [Fact]
    public async Task ListThread_ReturnsOnlyThatVideosComments_InDateOrder()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var other = await AddVideoAsync(db, "Other");
        var service = new CommentService(db);
        var first = await service.CreateAsync(ViewerOf(user), video.Id, "first");
        var second = await service.CreateAsync(ViewerOf(user), video.Id, "second");
        await service.CreateAsync(ViewerOf(user), other.Id, "elsewhere");

        var thread = await service.ListThreadAsync(Viewer.Anonymous, video.Id);

        Assert.Equal([first.Id, second.Id], thread.Select(comment => comment.Id));
        Assert.All(thread, comment => Assert.Empty(comment.Replies));
        Assert.Equal("alice", thread[0].AuthorUsername);
    }

    [Fact]
    public async Task ListThread_OnDeletedVideo_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddVideoAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new CommentService(db).ListThreadAsync(Viewer.Anonymous, deleted.Id));
    }

    [Fact]
    public async Task Reply_AndListThread_AfterVideoSoftDeleted_Throw()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var comment = await service.CreateAsync(ViewerOf(user), video.Id, "hi");
        video.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<NotFoundException>(() => service.ReplyAsync(ViewerOf(user), comment.Id, "reply"));
        await Assert.ThrowsAsync<NotFoundException>(() => service.ListThreadAsync(Viewer.Anonymous, video.Id));
    }

    [Fact]
    public async Task Get_OnDeletedVideo_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var comment = await new CommentService(db).CreateAsync(ViewerOf(user), video.Id, "hi");
        video.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<NotFoundException>(() => new CommentService(db).GetAsync(Viewer.Anonymous, comment.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => new CommentService(db).GetAsync(Viewer.Anonymous, 999));
    }

    [Fact]
    public async Task Delete_ByAuthor_SoftDeletesAndHidesText()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var comment = await service.CreateAsync(ViewerOf(user), video.Id, "secret");

        await service.DeleteAsync(ViewerOf(user), comment.Id);

        var stored = await service.GetAsync(Viewer.Anonymous, comment.Id);
        Assert.NotNull(stored.DeletedWhen);
        var shown = Assert.Single(await service.ListThreadAsync(Viewer.Anonymous, video.Id));
        Assert.True(shown.IsDeleted);
        Assert.Equal(CommentResponse.RemovedText, shown.Text);
        Assert.Equal(CommentResponse.RemovedText, CommentResponse.From(stored).Text);
    }

    [Fact]
    public async Task Delete_ByOtherUser_Throws()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var comment = await service.CreateAsync(ViewerOf(author), video.Id, "hi");

        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(ViewerOf(other), comment.Id));
    }

    [Fact]
    public async Task Delete_Twice_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var comment = await service.CreateAsync(ViewerOf(user), video.Id, "hi");
        await service.DeleteAsync(ViewerOf(user), comment.Id);

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(ViewerOf(user), comment.Id));
    }

    [Fact]
    public async Task Reply_NestsUnderParentAndReplyToReplyNestsTwoLevels()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var top = await service.CreateAsync(ViewerOf(user), video.Id, "top");
        var reply = await service.ReplyAsync(ViewerOf(user), top.Id, "  reply  ");
        var nested = await service.ReplyAsync(ViewerOf(user), reply.Id, "nested");

        var thread = await service.ListThreadAsync(Viewer.Anonymous, video.Id);

        var root = Assert.Single(thread);
        Assert.Equal("reply", Assert.Single(root.Replies).Text);
        Assert.Equal(nested.Id, Assert.Single(root.Replies[0].Replies).Id);
    }

    [Fact]
    public async Task Reply_WithBlankTextOrMissingParent_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var top = await service.CreateAsync(ViewerOf(user), video.Id, "top");

        await Assert.ThrowsAsync<InvalidInputException>(() => service.ReplyAsync(ViewerOf(user), top.Id, "  "));
        await Assert.ThrowsAsync<NotFoundException>(() => service.ReplyAsync(ViewerOf(user), 999, "hi"));
    }

    [Fact]
    public async Task Reply_ToDeletedParent_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var top = await service.CreateAsync(ViewerOf(user), video.Id, "top");
        await service.DeleteAsync(ViewerOf(user), top.Id);

        await Assert.ThrowsAsync<ConflictException>(() => service.ReplyAsync(ViewerOf(user), top.Id, "hi"));
    }

    [Fact]
    public async Task Delete_Parent_KeepsRepliesVisible()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var video = await AddVideoAsync(db);
        var service = new CommentService(db);
        var top = await service.CreateAsync(ViewerOf(user), video.Id, "top");
        await service.ReplyAsync(ViewerOf(user), top.Id, "kept");
        await service.DeleteAsync(ViewerOf(user), top.Id);

        var root = Assert.Single(await service.ListThreadAsync(Viewer.Anonymous, video.Id));

        Assert.Equal(CommentResponse.RemovedText, root.Text);
        Assert.Equal("kept", Assert.Single(root.Replies).Text);
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
