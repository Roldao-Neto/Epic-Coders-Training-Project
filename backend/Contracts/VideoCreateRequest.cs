using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record VideoCreateRequest(
    [Required, MaxLength(VideoRequest.UrlMaxLength)] string Url,
    [Required, MaxLength(VideoRequest.TitleMaxLength)] string Title,
    [Range(0, VideoRequest.DurationMaxSeconds)] int DurationSeconds,
    [Required, Range(1, int.MaxValue)] int? RoadmapId)
{
    public VideoRequest ToVideoRequest() => new(Url, Title, DurationSeconds);
}
