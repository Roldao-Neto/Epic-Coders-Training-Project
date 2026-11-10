using backend.Contracts;
using backend.Models;

namespace backend.Services;

public static class Reactions
{
    public static void Toggle(List<User> chosen, List<User> opposite, User caller)
    {
        if (chosen.RemoveAll(user => user.Id == caller.Id) > 0)
            return;

        chosen.Add(caller);
        opposite.RemoveAll(user => user.Id == caller.Id);
    }

    public static ReactionResponse StateFor(List<User> likes, List<User> dislikes, int callerId) => new(
        likes.Count,
        dislikes.Count,
        likes.Any(user => user.Id == callerId),
        dislikes.Any(user => user.Id == callerId));
}
