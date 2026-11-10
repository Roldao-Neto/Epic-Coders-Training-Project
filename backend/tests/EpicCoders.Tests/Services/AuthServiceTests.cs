using backend.Data;
using backend.Models;
using backend.Services;
using backend.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Services;

public class AuthServiceTests
{
    [Fact]
    public async Task NewEmail_CreatesUserWithFreshMetrics()
    {
        await using var db = CreateDatabase();
        var service = CreateService(db);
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
        var service = CreateService(db);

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
        var service = CreateService(db);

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
        var service = CreateService(db);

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
        var service = CreateService(db);

        var account = await service.ProvisionAccountAsync(username, "other@example.com");

        Assert.Equal(new string('a', 37) + "-1", account.Username);
        Assert.True(account.Username.Length <= 39);
    }

    [Fact]
    public async Task ListedNewEmail_CreatesAdminWithoutMetrics()
    {
        await using var db = CreateDatabase();
        var service = CreateService(db, " Octocat@EXAMPLE.com , other@example.com");

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.IsType<Admin>(account);
        Assert.Empty(db.Metrics);
    }

    [Fact]
    public async Task UnlistedNewEmail_CreatesUser()
    {
        await using var db = CreateDatabase();
        var service = CreateService(db, "other@example.com");

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.IsType<User>(account);
        Assert.Single(db.Metrics);
    }

    [Fact]
    public async Task ListedExistingUserWithoutLinks_IsPromoted()
    {
        await using var db = CreateDatabase();
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        var userId = user.Id;
        var converter = new InMemoryAccountTypeConverter(db);
        var service = CreateService(db, "OCTOCAT@example.com", converter);
        var before = DateTime.UtcNow;

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.Equal([userId], converter.ConvertedIds);
        Assert.IsType<Admin>(account);
        Assert.Equal(userId, account.Id);
        Assert.InRange(account.LastLogin!.Value, before, DateTime.UtcNow);
        Assert.Empty(db.Metrics);
    }

    [Theory]
    [InlineData("teamMember")]
    [InlineData("disbandedTeamCreator")]
    [InlineData("studyGroupManager")]
    [InlineData("studyGroupMember")]
    public async Task ListedExistingUserWithLinks_StaysUser(string link)
    {
        await using var db = CreateDatabase();
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        var other = await TestAccounts.AddUserAsync(db, "other");
        var disbanded = link == "disbandedTeamCreator" ? DateTime.UtcNow : (DateTime?)null;

        switch (link)
        {
            case "teamMember":
            case "disbandedTeamCreator":
                db.Teams.Add(new Team
                {
                    Name = "team",
                    CreationDate = DateTime.UtcNow,
                    DeletedWhen = disbanded,
                    Creator = link == "teamMember" ? other : user,
                    Manager = other,
                    Members = link == "teamMember" ? [user] : [],
                    Metrics = new Metric()
                });
                break;
            case "studyGroupManager":
                db.StudyGroups.Add(new StudyGroup { Name = "group", Creator = other, Manager = user, Members = [] });
                break;
            default:
                db.StudyGroups.Add(new StudyGroup { Name = "group", Creator = other, Manager = other, Members = [user] });
                break;
        }
        await db.SaveChangesAsync();
        var converter = new InMemoryAccountTypeConverter(db);
        var service = CreateService(db, "octocat@example.com", converter);

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.Empty(converter.ConvertedIds);
        Assert.IsType<User>(account);
    }

    [Theory]
    [InlineData("octocat@example.com")]
    [InlineData("")]
    public async Task ExistingAdmin_StaysAdmin(string adminEmails)
    {
        await using var db = CreateDatabase();
        await TestAccounts.AddAdminAsync(db, "octocat");
        var converter = new InMemoryAccountTypeConverter(db);
        var service = CreateService(db, adminEmails, converter);

        var account = await service.ProvisionAccountAsync("octocat", "octocat@example.com");

        Assert.Empty(converter.ConvertedIds);
        Assert.IsType<Admin>(account);
    }

    [Fact]
    public async Task ListedDeactivatedUser_IsRefusedWithoutConversion()
    {
        await using var db = CreateDatabase();
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        user.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();
        var converter = new InMemoryAccountTypeConverter(db);
        var service = CreateService(db, "octocat@example.com", converter);

        await Assert.ThrowsAsync<AccountDeactivatedException>(
            () => service.ProvisionAccountAsync("octocat", "octocat@example.com"));

        Assert.Empty(converter.ConvertedIds);
    }

    private static AuthService CreateService(AppDbContext db, string adminEmails = "", InMemoryAccountTypeConverter? converter = null) =>
        new(db, Options.Create(new AdminOptions { Emails = adminEmails }), converter ?? new InMemoryAccountTypeConverter(db), NullLogger<AuthService>.Instance);

    private static AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
}
