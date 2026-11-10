namespace backend.Contracts;

public sealed record ReactionResponse(int Likes, int Dislikes, bool Liked, bool Disliked);
