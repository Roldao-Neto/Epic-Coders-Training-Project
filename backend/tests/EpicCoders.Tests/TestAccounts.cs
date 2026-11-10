using backend.Authorization;
using backend.Data;
using backend.Models;

namespace EpicCoders.Tests;

internal static class TestAccounts
{
    public static Viewer ViewerOf(Account account) => new(account.Id, account is Admin);

    public static async Task<User> AddUserAsync(AppDbContext db, string username)
    {
        var user = new User
        {
            Username = username,
            Email = $"{username}@example.com",
            CreationDate = DateTime.UtcNow,
            Metrics = new Metric()
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    public static async Task<Admin> AddAdminAsync(AppDbContext db, string username)
    {
        var admin = new Admin { Username = username, Email = $"{username}@example.com", CreationDate = DateTime.UtcNow };
        db.Admins.Add(admin);
        await db.SaveChangesAsync();
        return admin;
    }
}
