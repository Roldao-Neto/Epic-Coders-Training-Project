using backend.Data;
using backend.Data.Seeding;
using backend.Models;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

using Npgsql;

namespace EpicCoders.Tests.Services;

public class PostgresDevDataSeederTests : IAsyncLifetime
{
    private static readonly string[] Tables = ["Accounts", "Metrics", "Roadmaps", "Videos", "Questions", "Teams", "StudyGroups", "Comments"];

    private string connectionString = "";
    private AppDbContext db = null!;
    private bool enabled;

    public async Task InitializeAsync()
    {
        var variable = Environment.GetEnvironmentVariable(PostgresFactAttribute.ConnectionStringVariable);
        enabled = !string.IsNullOrWhiteSpace(variable);
        connectionString = new NpgsqlConnectionStringBuilder(variable ?? "")
        {
            Database = $"epic_coders_test_{Guid.NewGuid():N}",
            Pooling = false
        }.ConnectionString;
        db = NewContext();
        if (enabled)
        {
            try
            {
                await db.Database.MigrateAsync();
            }
            catch
            {
                await db.Database.EnsureDeletedAsync();
                await db.DisposeAsync();
                throw;
            }
        }
    }

    public async Task DisposeAsync()
    {
        if (enabled)
        {
            await db.Database.EnsureDeletedAsync();
        }
        await db.DisposeAsync();
    }

    private AppDbContext NewContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options);

    private static DevDataSeeder SeederOn(AppDbContext context) =>
        new(context, TestLimits.Default, NullLogger<DevDataSeeder>.Instance);

    // Table names are fixed test literals.
#pragma warning disable EF1002
    private async Task<Dictionary<string, int>> CountsAsync(AppDbContext context)
    {
        var counts = new Dictionary<string, int>();
        foreach (var table in Tables)
        {
            counts[table] = await context.Database.SqlQueryRaw<int>($"SELECT COUNT(*)::int AS \"Value\" FROM \"{table}\"").SingleAsync();
        }
        return counts;
    }
#pragma warning restore EF1002

    [PostgresFact]
    public async Task Seed_AddsContentOnceAndLeavesExistingRowsUnchanged()
    {
        var first = await TestAccounts.AddUserAsync(db, "fake-student-1");
        await TestAccounts.AddUserAsync(db, "fake-student-2");
        await TestAccounts.AddAdminAsync(db, "Roldao-Neto");
        await TestContent.AddQuestionAsync(db, "Pre-existing", author: first);
        var before = await CountsAsync(db);
        var existing = await db.Accounts.AsNoTracking().OrderBy(account => account.Id).ToListAsync();

        Assert.Equal(DevSeedResult.Seeded, await SeederOn(db).SeedAsync());
        db.ChangeTracker.Clear();

        var after = await CountsAsync(db);
        Assert.Equal(6, after["Accounts"] - before["Accounts"]);
        Assert.Equal(5, after["Roadmaps"] - before["Roadmaps"]);
        Assert.Equal(8, after["Videos"] - before["Videos"]);
        Assert.Equal(6, after["Questions"] - before["Questions"]);
        Assert.Equal(2, after["Teams"] - before["Teams"]);
        Assert.Equal(2, after["StudyGroups"] - before["StudyGroups"]);
        Assert.Equal(7, after["Comments"] - before["Comments"]);

        foreach (var original in existing)
        {
            var current = await db.Accounts.AsNoTracking().SingleAsync(account => account.Id == original.Id);
            Assert.Equal(original.GetType(), current.GetType());
            Assert.Equal(original.Username, current.Username);
            Assert.Equal(original.Email, current.Email);
            Assert.Equal(original.CreationDate, current.CreationDate);
            Assert.Equal(original.LastLogin, current.LastLogin);
        }

        var lastVerdicts = await db.Users.AsNoTracking()
            .SelectMany(user => user.QuestionTried, (user, tried) => new { user.Username, tried.Question.Title, tried.LastVerdict })
            .OrderBy(row => row.Username).ToListAsync();
        Assert.Equal(
            [(DevSeedData.Ana, DevSeedData.GridPathQuestion, Verdict.TimeLimit), (DevSeedData.Beatriz, DevSeedData.WatermelonQuestion, Verdict.WrongAnswer), (DevSeedData.Carla, DevSeedData.ClassicDijkstraQuestion, Verdict.RuntimeError)],
            lastVerdicts.Select(row => (row.Username, row.Title, row.LastVerdict)));

        await using var fresh = NewContext();
        Assert.Equal(DevSeedResult.AlreadySeeded, await SeederOn(fresh).SeedAsync());
        Assert.Equal(after, await CountsAsync(fresh));
    }

    [PostgresFact]
    public async Task Seed_UsernameCollision_SkipsAndAddsNothing()
    {
        await TestAccounts.AddUserAsync(db, DevSeedData.Ana);
        var before = await CountsAsync(db);

        Assert.Equal(DevSeedResult.SkippedCollision, await SeederOn(db).SeedAsync());

        Assert.Equal(before, await CountsAsync(db));
        Assert.Equal(1, before["Accounts"]);
    }
}
