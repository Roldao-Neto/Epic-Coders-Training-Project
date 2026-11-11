using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class UserProfileService(AppDbContext db)
{
    public async Task<User> GetAsync(int userId, CancellationToken cancellationToken = default) =>
        await db.Users
            .Include(user => user.Metrics)
            .Include(user => user.Team)
            .Include(user => user.QuestionSolved)
            .Include(user => user.QuestionTried).ThenInclude(tried => tried.Question)
            .SingleOrDefaultAsync(user => user.Id == userId && user.DeletedWhen == null, cancellationToken)
        ?? throw new NotFoundException("User not found.");
}
