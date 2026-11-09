using System.ComponentModel.DataAnnotations;

namespace backend.Configuration;

public sealed class GitHubOptions
{
    public const string Scheme = "GitHub";
    public const string SectionName = "GitHub";

    [Required]
    public string ClientId { get; set; } = string.Empty;

    [Required]
    public string ClientSecret { get; set; } = string.Empty;

    public string CallbackPath { get; set; } = "/api/auth/callback";
}
