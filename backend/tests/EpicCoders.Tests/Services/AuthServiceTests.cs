using backend.Data;
using backend.Models;
using backend.Services;
using Microsoft.EntityFrameworkCore;

namespace EpicCoders.Tests.Services;

public class AuthServiceTests
{
    [Fact]
    public async Task NewEmail_CreatesUserWithFreshMetrics()
    {
        await using var db = CreateDatabase();
        var service = new AuthService(db);
        var before = DateTime.UtcNow;

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        var user = Assert.IsType<User>(account);
        Assert.Equal("octocat", user.Username);
        Assert.Equal("octocat@example.com", user.Email);
        Assert.InRange(user.CreationDate, before, DateTime.UtcNow);
        Assert.Equal(DateTimeKind.Utc, user.CreationDate.Kind);
        Assert.Null(user.LastLogin);
        Assert.Null(user.DeletedWhen);

        var metrics = Assert.Single(db.Metrics);
        Assert.Equal(0, metrics.N_Attempts);
        Assert.Equal(user.Id, db.Entry(metrics).Property<int?>("UserId").CurrentValue);
    }

    [Fact]
    public async Task ExistingEmail_UpdatesLastLogin()
    {
        await using var db = CreateDatabase();
        var user = new User
        {
            Username = "octocat",
            Email = "octocat@example.com",
            CreationDate = DateTime.UtcNow.AddDays(-30),
            LastLogin = DateTime.UtcNow.AddDays(-7),
            Metrics = new Metric()
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var previousLogin = user.LastLogin;
        var before = DateTime.UtcNow;
        var service = new AuthService(db);

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.Equal(user.Id, account.Id);
        Assert.NotNull(account.LastLogin);
        Assert.InRange(account.LastLogin.Value, before, DateTime.UtcNow);
        Assert.Equal(DateTimeKind.Utc, account.LastLogin.Value.Kind);
        Assert.True(account.LastLogin > previousLogin);
        Assert.Equal(1, await db.Users.CountAsync());
    }

    [Fact]
    public async Task DeactivatedAccount_IsRefused()
    {
        await using var db = CreateDatabase();
        var user = new User
        {
            Username = "octocat",
            Email = "octocat@example.com",
            CreationDate = DateTime.UtcNow.AddDays(-30),
            LastLogin = DateTime.UtcNow.AddDays(-7),
            DeletedWhen = DateTime.UtcNow.AddDays(-1),
            Metrics = new Metric()
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var previousLogin = user.LastLogin;
        var service = new AuthService(db);

        await Assert.ThrowsAsync<AccountDeactivatedException>(
            () => service.ProvisionAccountAsync("octocat", "octocat@example.com"));

        Assert.Equal(previousLogin, user.LastLogin);
        Assert.Equal(1, await db.Users.CountAsync());
    }

    [Fact]
    public async Task TakenUsername_GetsIncrementalSuffix()
    {
        await using var db = CreateDatabase();
        db.Users.Add(new User
        {
            Username = "octocat",
            Email = "taken@example.com",
            CreationDate = DateTime.UtcNow,
            Metrics = new Metric()
        });
        await db.SaveChangesAsync();
        var service = new AuthService(db);

        var first = await service.ProvisionAccountAsync("octocat", "first@example.com");
        var second = await service.ProvisionAccountAsync("octocat", "second@example.com");

        Assert.Equal("octocat-1", first.Username);
        Assert.Equal("octocat-2", second.Username);
    }

    [Fact]
    public async Task TakenUsername_StaysWithinGitHubLengthLimit()
    {
        await using var db = CreateDatabase();
        var username = new string('a', 39);
        db.Users.Add(new User
        {
            Username = username,
            Email = "taken@example.com",
            CreationDate = DateTime.UtcNow,
            Metrics = new Metric()
        });
        await db.SaveChangesAsync();
        var service = new AuthService(db);

        var account = await service.ProvisionAccountAsync(username, "other@example.com");

        Assert.Equal(new string('a', 37) + "-1", account.Username);
        Assert.True(account.Username.Length <= 39);
    }

    private static AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
}
