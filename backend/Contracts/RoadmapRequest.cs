using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record RoadmapRequest(
    [Required, MaxLength(RoadmapRequest.TitleMaxLength)] string Title,
    bool IsOpenAccess,
    [Range(1, int.MaxValue)] int? ParentId = null,
    [Range(0, int.MaxValue)] int Position = 0)
{
    public const int TitleMaxLength = 200;
}
