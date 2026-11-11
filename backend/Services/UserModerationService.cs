using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class UserModerationService(AppDbContext db)
{
    public async Task BanFromVideosAsync(int userId, CancellationToken cancellationToken = default)
    {
        var user = await FindActiveUserAsync(userId, cancellationToken);
        user.VideoBannedWhen ??= DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task UnbanFromVideosAsync(int userId, CancellationToken cancellationToken = default)
    {
        var user = await FindActiveUserAsync(userId, cancellationToken);
        user.VideoBannedWhen = null;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<List<User>> ListVideoBannedAsync(CancellationToken cancellationToken = default) =>
        await db.Users
            .Where(user => user.DeletedWhen == null && user.VideoBannedWhen != null)
            .OrderByDescending(user => user.VideoBannedWhen)
            .ThenBy(user => user.Id)
            .ToListAsync(cancellationToken);

    private async Task<User> FindActiveUserAsync(int userId, CancellationToken cancellationToken) =>
        await db.Users.SingleOrDefaultAsync(user => user.Id == userId && user.DeletedWhen == null, cancellationToken)
        ?? throw new NotFoundException("User not found.");
}
