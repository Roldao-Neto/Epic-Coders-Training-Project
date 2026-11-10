using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record VideoRequest(
    [Required, MaxLength(VideoRequest.UrlMaxLength)] string Url,
    [Required, MaxLength(VideoRequest.TitleMaxLength)] string Title,
    [Range(0, VideoRequest.DurationMaxSeconds)] int DurationSeconds)
{
    public const int UrlMaxLength = 2048;
    public const int TitleMaxLength = 200;
    public const int DurationMaxSeconds = 86400;
}
