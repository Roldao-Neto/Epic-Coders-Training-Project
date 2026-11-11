using backend.Authorization;
using backend.Models;
using backend.Services;

namespace backend.Contracts;

public sealed record RoadmapResponse(int Id, string Title, bool IsOpenAccess, int Position, int? ParentId, IReadOnlyList<RoadmapSummaryResponse> Children, IReadOnlyList<RoadmapVideoResponse> Videos)
{
    public static RoadmapResponse From(Roadmap roadmap, Viewer viewer)
    {
        var authenticated = viewer.AccountId is not null;
        var isVisible = VideoVisibility.VisiblePredicate(viewer);
        return new(
            roadmap.Id,
            roadmap.Title,
            roadmap.IsOpenAccess,
            roadmap.Position,
            VisibleParentId(roadmap, authenticated),
            [.. roadmap.Roadmaps
                .Where(child => child.DeletedWhen == null && (authenticated || child.IsOpenAccess))
                .OrderBy(child => child.Position)
                .ThenBy(child => child.Id)
                .Select(child => new RoadmapSummaryResponse(child.Id, child.Title, child.IsOpenAccess, child.Position))],
            [.. roadmap.Videos
                .Where(isVisible)
                .OrderBy(video => video.Position)
                .ThenBy(video => video.Id)
                .Select(video => new RoadmapVideoResponse(video.Id, video.Title, video.Url, (int)video.Duration.TotalSeconds, video.Position, video.Status, video.Author?.Id, video.Author?.Username, video.RejectionReason))]);
    }

    private static int? VisibleParentId(Roadmap roadmap, bool authenticated) =>
        roadmap.Father is { } father && (authenticated || (father.IsOpenAccess && father.DeletedWhen == null)) ? father.Id : null;
}

public sealed record RoadmapSummaryResponse(int Id, string Title, bool IsOpenAccess, int Position);

public sealed record RoadmapVideoResponse(int Id, string Title, string Url, int DurationSeconds, int Position, VideoStatus Status, int? AuthorId, string? AuthorUsername, string? RejectionReason);
