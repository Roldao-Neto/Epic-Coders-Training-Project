using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record VideoPlacementRequest(
    [Required, Range(1, int.MaxValue)] int? RoadmapId,
    [Range(0, int.MaxValue)] int Position);
