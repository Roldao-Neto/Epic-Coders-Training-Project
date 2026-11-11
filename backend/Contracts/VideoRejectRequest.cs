using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record VideoRejectRequest([Required, MaxLength(VideoRejectRequest.ReasonMaxLength)] string Reason)
{
    public const int ReasonMaxLength = 500;
}
