using backend.Models;

namespace backend.Contracts;

public sealed record VideoBannedUserResponse(int Id, string Username, DateTime BannedWhen)
{
    public static VideoBannedUserResponse From(User user) => new(user.Id, user.Username, user.VideoBannedWhen!.Value);
}
