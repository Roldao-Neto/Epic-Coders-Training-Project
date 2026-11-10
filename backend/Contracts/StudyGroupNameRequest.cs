using System.ComponentModel.DataAnnotations;

namespace backend.Contracts;

public sealed record StudyGroupNameRequest([Required, MaxLength(StudyGroupNameRequest.NameMaxLength)] string Name)
{
    public const int NameMaxLength = 64;
}
