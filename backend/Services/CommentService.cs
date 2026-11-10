using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class CommentService(AppDbContext db)
{
    public async Task<Comment> CreateAsync(Viewer viewer, int videoId, string text, CancellationToken cancellationToken = default)
    {
        var author = await FindAuthorAsync(viewer, "Only active accounts can comment on videos.", cancellationToken);
        await EnsureVideoVisibleAsync(viewer, videoId, cancellationToken);

        var comment = new Comment { Text = CleanText(text), Date = DateTime.UtcNow, Author = author };
        db.Comments.Add(comment);
        db.Entry(comment).Property("VideoId").CurrentValue = videoId;
        await db.SaveChangesAsync(cancellationToken);
        return comment;
    }

    public async Task<Comment> ReplyAsync(Viewer viewer, int parentId, string text, CancellationToken cancellationToken = default)
    {
        var author = await FindAuthorAsync(viewer, "Only active accounts can reply to comments.", cancellationToken);
        var parent = await GetAsync(viewer, parentId, cancellationToken);
        if (parent.DeletedWhen is not null)
            throw new ConflictException("Cannot reply to a deleted comment.");

        var reply = new Comment { Text = CleanText(text), Date = DateTime.UtcNow, Author = author, Parent = parent };
        db.Comments.Add(reply);
        db.Entry(reply).Property("VideoId").CurrentValue = db.Entry(parent).Property("VideoId").CurrentValue;
        await db.SaveChangesAsync(cancellationToken);
        return reply;
    }

    public async Task<Comment> GetAsync(Viewer viewer, int commentId, CancellationToken cancellationToken = default) =>
        await db.Comments
            .Include(comment => comment.Author)
            .Where(comment => comment.Id == commentId
                && db.Videos.Where(VideoVisibility.VisibleTo(viewer)).Any(video => video.Comments.Any(videoComment => videoComment.Id == comment.Id)))
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException("Comment not found.");

    public async Task<List<CommentResponse>> ListThreadAsync(Viewer viewer, int videoId, CancellationToken cancellationToken = default)
    {
        await EnsureVideoVisibleAsync(viewer, videoId, cancellationToken);

        var flat = await db.Comments
            .Include(comment => comment.Author)
            .Where(comment => EF.Property<int?>(comment, "VideoId") == videoId)
            .Select(comment => new { Comment = comment, ParentId = EF.Property<int?>(comment, "ParentId") })
            .ToListAsync(cancellationToken);

        var childrenByParent = flat
            .Where(row => row.ParentId is not null)
            .ToLookup(row => row.ParentId!.Value, row => row.Comment);

        List<CommentResponse> BuildReplies(int parentId) =>
            childrenByParent[parentId]
                .OrderBy(reply => reply.Date).ThenBy(reply => reply.Id)
                .Select(reply => CommentResponse.From(reply, BuildReplies(reply.Id)))
                .ToList();

        return flat
            .Where(row => row.ParentId is null)
            .Select(row => row.Comment)
            .OrderBy(comment => comment.Date).ThenBy(comment => comment.Id)
            .Select(comment => CommentResponse.From(comment, BuildReplies(comment.Id)))
            .ToList();
    }

    public async Task DeleteAsync(Viewer viewer, int commentId, CancellationToken cancellationToken = default)
    {
        var comment = await GetAsync(viewer, commentId, cancellationToken);

        if (!viewer.IsAdmin && comment.Author.Id != viewer.AccountId)
            throw new ForbiddenException("Only the author or an admin can delete a comment.");
        if (comment.DeletedWhen is not null)
            throw new ConflictException("The comment is already deleted.");

        comment.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<Account> FindAuthorAsync(Viewer viewer, string forbiddenMessage, CancellationToken cancellationToken) =>
        await db.Accounts.SingleOrDefaultAsync(account => account.Id == viewer.AccountId && account.DeletedWhen == null, cancellationToken)
        ?? throw new ForbiddenException(forbiddenMessage);

    private async Task EnsureVideoVisibleAsync(Viewer viewer, int videoId, CancellationToken cancellationToken)
    {
        var visible = await db.Videos.Where(VideoVisibility.VisibleTo(viewer)).AnyAsync(video => video.Id == videoId, cancellationToken);
        if (!visible)
            throw new NotFoundException("Video not found.");
    }

    private static string CleanText(string text)
    {
        var trimmed = text?.Trim();
        if (string.IsNullOrEmpty(trimmed))
            throw new InvalidInputException("The comment text cannot be blank.");
        return trimmed;
    }
}
