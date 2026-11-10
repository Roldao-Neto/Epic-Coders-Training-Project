using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class TeamService(AppDbContext db)
{
    public const int MaxMembers = 3;

    public async Task<Team> CreateAsync(int callerId, string name, CancellationToken cancellationToken = default)
    {
        var validName = ValidateName(name);
        var caller = await GetUserAsync(callerId, cancellationToken);
        if (caller.Team is not null)
            throw new ConflictException("You already belong to a team.");

        var team = new Team
        {
            Name = validName,
            CreationDate = DateTime.UtcNow,
            Creator = caller,
            Manager = caller,
            Members = [caller],
            Metrics = new Metric()
        };

        db.Teams.Add(team);
        await db.SaveChangesAsync(cancellationToken);
        return team;
    }

    public async Task<List<Team>> ListAsync(CancellationToken cancellationToken = default) =>
        await ActiveTeams().OrderBy(team => team.Id).ToListAsync(cancellationToken);

    public async Task<Team> GetAsync(int teamId, CancellationToken cancellationToken = default) =>
        await ActiveTeams().SingleOrDefaultAsync(team => team.Id == teamId, cancellationToken)
        ?? throw new NotFoundException("Team not found.");

    public async Task<Metric> GetMetricsAsync(int teamId, CancellationToken cancellationToken = default)
    {
        var team = await ActiveTeams().Include(team => team.Metrics)
            .SingleOrDefaultAsync(team => team.Id == teamId, cancellationToken)
            ?? throw new NotFoundException("Team not found.");
        return team.Metrics;
    }

    public async Task<Team> RenameAsync(int callerId, int teamId, string name, CancellationToken cancellationToken = default)
    {
        var validName = ValidateName(name);
        var team = await GetManagedTeamAsync(callerId, teamId, cancellationToken);

        team.Name = validName;
        await db.SaveChangesAsync(cancellationToken);
        return team;
    }

    public async Task DisbandAsync(int callerId, int teamId, CancellationToken cancellationToken = default)
    {
        var team = await GetManagedTeamAsync(callerId, teamId, cancellationToken);

        team.DeletedWhen = DateTime.UtcNow;
        team.Members.Clear();
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<Team> JoinAsync(int callerId, int teamId, CancellationToken cancellationToken = default)
    {
        var caller = await GetUserAsync(callerId, cancellationToken);
        var team = await GetAsync(teamId, cancellationToken);
        if (caller.Team is not null)
            throw new ConflictException("You already belong to a team.");
        if (team.Members.Count >= MaxMembers)
            throw new ConflictException($"The team already has {MaxMembers} members.");

        team.Members.Add(caller);
        await db.SaveChangesAsync(cancellationToken);
        return team;
    }

    public async Task LeaveAsync(int callerId, int teamId, CancellationToken cancellationToken = default)
    {
        var team = await GetAsync(teamId, cancellationToken);
        var member = team.Members.SingleOrDefault(user => user.Id == callerId)
            ?? throw new ConflictException("You are not a member of this team.");
        if (team.Manager.Id == callerId)
            throw new ConflictException("The manager cannot leave: transfer management or disband the team.");

        team.Members.Remove(member);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<Team> TransferManagerAsync(int callerId, int teamId, int newManagerId, CancellationToken cancellationToken = default)
    {
        var team = await GetManagedTeamAsync(callerId, teamId, cancellationToken);
        if (newManagerId == callerId)
            throw new ConflictException("You are already the manager.");

        team.Manager = team.Members.SingleOrDefault(user => user.Id == newManagerId)
            ?? throw new ConflictException("The new manager must be a member of the team.");
        await db.SaveChangesAsync(cancellationToken);
        return team;
    }

    private IQueryable<Team> ActiveTeams() =>
        db.Teams
            .Include(team => team.Creator)
            .Include(team => team.Manager)
            .Include(team => team.Members)
            .Where(team => team.DeletedWhen == null);

    private async Task<User> GetUserAsync(int userId, CancellationToken cancellationToken) =>
        await db.Users.Include(user => user.Team).SingleOrDefaultAsync(user => user.Id == userId, cancellationToken)
        ?? throw new ForbiddenException("Only users can belong to teams.");

    private async Task<Team> GetManagedTeamAsync(int callerId, int teamId, CancellationToken cancellationToken)
    {
        var team = await GetAsync(teamId, cancellationToken);
        if (team.Manager.Id != callerId)
            throw new ForbiddenException("Only the team manager can do this.");

        return team;
    }

    private static string ValidateName(string name) =>
        string.IsNullOrWhiteSpace(name)
            ? throw new InvalidInputException("The team name cannot be blank.")
            : name.Trim();
}
