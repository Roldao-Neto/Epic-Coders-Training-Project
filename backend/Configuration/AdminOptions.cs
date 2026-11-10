namespace backend.Configuration;

public sealed class AdminOptions
{
    public const string SectionName = "Admin";

    public string Emails { get; set; } = string.Empty;

    public IReadOnlySet<string> ListedEmails =>
        Emails
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

    public bool IsListed(string email) => ListedEmails.Contains(email.Trim());
}
