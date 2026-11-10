using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record TeamNameRequest([Required, MaxLength(TeamNameRequest.NameMaxLength)] string Name)
{
    public const int NameMaxLength = 64;
}
