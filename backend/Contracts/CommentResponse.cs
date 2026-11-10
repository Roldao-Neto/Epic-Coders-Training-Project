using backend.Models;

namespace backend.Contracts;

public sealed record CommentResponse(
    int Id,
    int AuthorId,
    string AuthorUsername,
    string Text,
    DateTime Date,
    bool IsDeleted,
    IReadOnlyList<CommentResponse> Replies)
{
    public const string RemovedText = "[comentário removido]";

    public static CommentResponse From(Comment comment, IReadOnlyList<CommentResponse>? replies = null)
    {
        var isDeleted = comment.DeletedWhen is not null;
        return new CommentResponse(
            comment.Id,
            comment.Author.Id,
            comment.Author.Username,
            isDeleted ? RemovedText : comment.Text,
            comment.Date,
            isDeleted,
            replies ?? []);
    }
}
