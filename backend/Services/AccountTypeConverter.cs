using backend.Data;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public interface IAccountTypeConverter
{
    Task ConvertUserToAdminAsync(int userId, CancellationToken cancellationToken = default);
}

public class PostgresAccountTypeConverter(AppDbContext db) : IAccountTypeConverter
{
    public async Task ConvertUserToAdminAsync(int userId, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        var converted = await db.Database.ExecuteSqlInterpolatedAsync(
            $"""UPDATE "Accounts" SET "AccountType" = 'admin', "VideoBannedWhen" = NULL WHERE "Id" = {userId} AND "AccountType" = 'user'""",
            cancellationToken);
        if (converted == 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            return;
        }

        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "QuestionLikes" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "QuestionDislikes" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "QuestionSolved" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "QuestionTried" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "VideoLikes" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "VideoDislikes" WHERE "UserId" = {userId}""", cancellationToken);
        await db.Database.ExecuteSqlInterpolatedAsync($"""DELETE FROM "Metrics" WHERE "UserId" = {userId}""", cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }
}
