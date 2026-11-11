using backend.Models;

namespace backend.Contracts;

public sealed record QuestionResponse(
    int Id,
    string Title,
    bool IsExternal,
    string QuestionPath,
    string? SolutionPath,
    int? AuthorId,
    string? AuthorUsername,
    int? VideoSolutionId,
    int Likes,
    int Dislikes)
{
    public static QuestionResponse From(Question question) => new(
        question.Id,
        question.Title,
        question.IsExternal,
        question.QuestionPath,
        question.SolutionPath,
        question.Author?.Id,
        question.Author?.Username,
        question.VideoSolution is { DeletedWhen: null, Status: VideoStatus.Approved } video ? video.Id : null,
        question.Likes.Count,
        question.Dislikes.Count);
}
