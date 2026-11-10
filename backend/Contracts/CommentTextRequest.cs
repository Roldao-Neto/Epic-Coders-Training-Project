using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record CommentTextRequest([Required, MaxLength(CommentTextRequest.TextMaxLength)] string Text)
{
    public const int TextMaxLength = 2000;
}
