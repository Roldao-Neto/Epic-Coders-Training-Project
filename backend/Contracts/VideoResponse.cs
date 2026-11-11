using backend.Models;

namespace backend.Contracts;

public sealed record VideoResponse(int Id, string Url, string Title, int DurationSeconds, int Likes, int Dislikes, int? AuthorId, string? AuthorUsername, int? RoadmapId, int Position, VideoStatus Status, string? RejectionReason)
{
    public static VideoResponse From(Video video) => new(
        video.Id,
        video.Url,
        video.Title,
        (int)video.Duration.TotalSeconds,
        video.Likes.Count,
        video.Dislikes.Count,
        video.Author?.Id,
        video.Author?.Username,
        video.Roadmap?.Id,
        video.Position,
        video.Status,
        video.RejectionReason);
}
