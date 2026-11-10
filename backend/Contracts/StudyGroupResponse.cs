using backend.Models;

namespace backend.Contracts;

public sealed record StudyGroupResponse(
    int Id,
    string Name,
    int CreatorId,
    int ManagerId,
    IReadOnlyList<StudyGroupMemberResponse> Members)
{
    public static StudyGroupResponse From(StudyGroup group) => new(
        group.Id,
        group.Name,
        group.Creator.Id,
        group.Manager.Id,
        [.. group.Members.OrderBy(member => member.Id).Select(member => new StudyGroupMemberResponse(member.Id, member.Username))]);
}

public sealed record StudyGroupMemberResponse(int Id, string Username);
