namespace backend.Configuration;

public static class SessionOptions
{
    public const string Scheme = "Session";
    public const string CookieName = "EpicCoders.Session";
    public static readonly TimeSpan SlidingExpiration = TimeSpan.FromDays(7);
}
