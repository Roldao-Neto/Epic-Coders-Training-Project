using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class StudyGroupService(AppDbContext db)
{
    public async Task<StudyGroup> CreateAsync(int callerId, string name, CancellationToken cancellationToken = default)
    {
        var validName = ValidateName(name);
        var caller = await GetUserAsync(callerId, cancellationToken);

        var group = new StudyGroup
        {
            Name = validName,
            Creator = caller,
            Manager = caller,
            Members = [caller]
        };

        db.StudyGroups.Add(group);
        await db.SaveChangesAsync(cancellationToken);
        return group;
    }

    public async Task<List<StudyGroup>> ListAsync(CancellationToken cancellationToken = default) =>
        await ActiveGroups().OrderBy(group => group.Id).ToListAsync(cancellationToken);

    public async Task<StudyGroup> GetAsync(int groupId, CancellationToken cancellationToken = default) =>
        await ActiveGroups().SingleOrDefaultAsync(group => group.Id == groupId, cancellationToken)
        ?? throw new NotFoundException("Study group not found.");

    public async Task<StudyGroup> RenameAsync(int callerId, int groupId, string name, CancellationToken cancellationToken = default)
    {
        var validName = ValidateName(name);
        var group = await GetManagedGroupAsync(callerId, groupId, cancellationToken);

        group.Name = validName;
        await db.SaveChangesAsync(cancellationToken);
        return group;
    }

    public async Task DisbandAsync(int callerId, int groupId, CancellationToken cancellationToken = default)
    {
        var group = await GetManagedGroupAsync(callerId, groupId, cancellationToken);

        group.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<StudyGroup> JoinAsync(int callerId, int groupId, CancellationToken cancellationToken = default)
    {
        var caller = await GetUserAsync(callerId, cancellationToken);
        var group = await GetAsync(groupId, cancellationToken);
        if (group.Members.Any(member => member.Id == callerId))
            throw new ConflictException("Already a member of this study group.");

        group.Members.Add(caller);
        await db.SaveChangesAsync(cancellationToken);
        return group;
    }

    public async Task LeaveAsync(int callerId, int groupId, CancellationToken cancellationToken = default)
    {
        var group = await GetAsync(groupId, cancellationToken);
        var membership = group.Members.SingleOrDefault(member => member.Id == callerId)
            ?? throw new ConflictException("Not a member of this study group.");
        if (group.Manager.Id == callerId)
            throw new ConflictException("The manager cannot leave; transfer management or disband the group first.");

        group.Members.Remove(membership);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<StudyGroup> TransferManagerAsync(int callerId, int groupId, int newManagerId, CancellationToken cancellationToken = default)
    {
        var group = await GetManagedGroupAsync(callerId, groupId, cancellationToken);
        if (newManagerId == callerId)
            throw new ConflictException("You are already the manager.");

        group.Manager = group.Members.SingleOrDefault(user => user.Id == newManagerId)
            ?? throw new ConflictException("The new manager must be a member of the study group.");
        await db.SaveChangesAsync(cancellationToken);
        return group;
    }

    private IQueryable<StudyGroup> ActiveGroups() =>
        db.StudyGroups
            .Include(group => group.Creator)
            .Include(group => group.Manager)
            .Include(group => group.Members)
            .Where(group => group.DeletedWhen == null);

    private async Task<User> GetUserAsync(int userId, CancellationToken cancellationToken) =>
        await db.Users.SingleOrDefaultAsync(user => user.Id == userId, cancellationToken)
        ?? throw new ForbiddenException("Only users can belong to study groups.");

    private async Task<StudyGroup> GetManagedGroupAsync(int callerId, int groupId, CancellationToken cancellationToken)
    {
        var group = await GetAsync(groupId, cancellationToken);
        if (group.Manager.Id != callerId)
            throw new ForbiddenException("Only the study group manager can do this.");

        return group;
    }

    private static string ValidateName(string name) =>
        string.IsNullOrWhiteSpace(name)
            ? throw new InvalidInputException("The study group name cannot be blank.")
            : name.Trim();
}
