namespace backend.Authorization;

public sealed record Viewer(int? AccountId, bool IsAdmin)
{
    public static Viewer Anonymous { get; } = new(null, false);
}
