using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

namespace EpicCoders.Tests;

internal sealed class InMemoryAccountTypeConverter(AppDbContext db) : IAccountTypeConverter
{
    public List<int> ConvertedIds { get; } = [];

    public async Task ConvertUserToAdminAsync(int userId, CancellationToken cancellationToken = default)
    {
        ConvertedIds.Add(userId);

        var user = await db.Users.Include(u => u.Metrics).SingleAsync(u => u.Id == userId, cancellationToken);
        var admin = new Admin
        {
            Id = user.Id,
            Username = user.Username,
            Email = user.Email,
            CreationDate = user.CreationDate,
            LastLogin = user.LastLogin
        };

        db.Metrics.Remove(user.Metrics);
        db.Users.Remove(user);
        await db.SaveChangesAsync(cancellationToken);
        db.ChangeTracker.Clear();

        db.Admins.Add(admin);
        await db.SaveChangesAsync(cancellationToken);
        db.ChangeTracker.Clear();
    }
}
