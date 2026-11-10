using backend.Models;

namespace backend.Contracts;

public sealed record TeamResponse(
    int Id,
    string Name,
    DateTime CreationDate,
    int CreatorId,
    int ManagerId,
    IReadOnlyList<TeamMemberResponse> Members)
{
    public static TeamResponse From(Team team) => new(
        team.Id,
        team.Name,
        team.CreationDate,
        team.Creator.Id,
        team.Manager.Id,
        [.. team.Members.OrderBy(member => member.Id).Select(member => new TeamMemberResponse(member.Id, member.Username))]);
}

public sealed record TeamMemberResponse(int Id, string Username);
