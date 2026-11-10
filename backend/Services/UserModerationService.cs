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

    private async Task<User> FindActiveUserAsync(int userId, CancellationToken cancellationToken) =>
        await db.Users.SingleOrDefaultAsync(user => user.Id == userId && user.DeletedWhen == null, cancellationToken)
        ?? throw new NotFoundException("User not found.");
}
