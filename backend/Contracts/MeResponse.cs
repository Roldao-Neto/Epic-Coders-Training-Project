namespace backend.Contracts;

public sealed record MeResponse(int Id, string Username, string Email, string Role, string? GithubName);
