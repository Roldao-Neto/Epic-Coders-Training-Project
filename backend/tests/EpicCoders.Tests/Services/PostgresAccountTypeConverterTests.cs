using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using Npgsql;

namespace EpicCoders.Tests.Services;

public class PostgresAccountTypeConverterTests : IAsyncLifetime
{
    private AppDbContext db = null!;
    private bool enabled;

    public async Task InitializeAsync()
    {
        var variable = Environment.GetEnvironmentVariable(PostgresFactAttribute.ConnectionStringVariable);
        enabled = !string.IsNullOrWhiteSpace(variable);
        var connection = new NpgsqlConnectionStringBuilder(variable ?? "")
        {
            Database = $"epic_coders_test_{Guid.NewGuid():N}",
            Pooling = false
        };
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connection.ConnectionString).Options;
        db = new AppDbContext(options);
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

    // Table names are fixed test literals, only the id is a parameter.
#pragma warning disable EF1002
    private Task<int> CountForUserAsync(string table, int userId) =>
        db.Database.SqlQueryRaw<int>($"SELECT COUNT(*)::int AS \"Value\" FROM \"{table}\" WHERE \"UserId\" = {{0}}", userId).SingleAsync();
#pragma warning restore EF1002

    [PostgresFact]
    public async Task ConvertUserToAdmin_ChangesTypeAndRemovesUserOnlyRows()
    {
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        var other = await TestAccounts.AddUserAsync(db, "hubot");
        var creationDate = user.CreationDate;
        var userId = user.Id;
        var userMetricId = user.Metrics.Id;

        var liked = await TestContent.AddQuestionAsync(db, "Liked", author: user);
        var disliked = await TestContent.AddQuestionAsync(db, "Disliked");
        var solved = await TestContent.AddQuestionAsync(db, "Solved");
        var tried = await TestContent.AddQuestionAsync(db, "Tried");
        var video = await TestContent.AddVideoAsync(db, "Video", author: user);
        var otherVideo = await TestContent.AddVideoAsync(db, "Other video");
        var comment = new Comment { Text = "hi", Date = DateTime.UtcNow, Author = user };
        video.Comments.Add(comment);

        user.VideoBannedWhen = DateTime.UtcNow;
        user.Metrics.Record(Verdict.Accepted);
        liked.Likes.Add(user);
        other.QuestionLikes.Add(solved);
        disliked.Dislikes.Add(user);
        solved.Metric.Record(Verdict.Accepted);
        user.QuestionSolved.Add(solved);
        user.QuestionTried.Add(new QuestionTried { User = user, Question = tried, LastVerdict = Verdict.WrongAnswer });
        video.Likes.Add(user);
        otherVideo.Dislikes.Add(user);
        await db.SaveChangesAsync();
        var solvedMetricAttempts = solved.Metric.N_Attempts;
        var likedId = liked.Id;
        var videoId = video.Id;
        var commentId = comment.Id;

        await new PostgresAccountTypeConverter(db).ConvertUserToAdminAsync(userId);
        db.ChangeTracker.Clear();

        var converted = Assert.IsType<Admin>(await db.Accounts.SingleAsync(account => account.Id == userId));
        Assert.Equal("octocat", converted.Username);
        Assert.Equal("octocat@example.com", converted.Email);
        Assert.Equal(creationDate, converted.CreationDate);

        Assert.Equal(0, await CountForUserAsync("Metrics", userId));
        foreach (var table in new[] { "QuestionLikes", "QuestionDislikes", "QuestionSolved", "QuestionTried", "VideoLikes", "VideoDislikes" })
        {
            Assert.Equal(0, await CountForUserAsync(table, userId));
        }

        Assert.Equal(1, await CountForUserAsync("QuestionLikes", other.Id));
        Assert.Equal(1, await db.Metrics.CountAsync(metric => metric.Id != userMetricId && metric.N_Attempts == solvedMetricAttempts && metric.N_Accepted == 1));
        Assert.Equal(userId, (await db.Questions.Include(q => q.Author).SingleAsync(q => q.Id == likedId)).Author!.Id);
        Assert.Equal(userId, (await db.Videos.Include(v => v.Author).SingleAsync(v => v.Id == videoId)).Author!.Id);
        Assert.Equal(userId, (await db.Comments.Include(c => c.Author).SingleAsync(c => c.Id == commentId)).Author.Id);
        Assert.Equal(4, await db.Questions.CountAsync());
        Assert.Equal(2, await db.Videos.CountAsync());
    }

    [PostgresFact]
    public async Task ConvertUserToAdmin_ClearsVideoBan()
    {
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        user.VideoBannedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        await new PostgresAccountTypeConverter(db).ConvertUserToAdminAsync(user.Id);

        var banned = await db.Database.SqlQueryRaw<int>("SELECT COUNT(*)::int AS \"Value\" FROM \"Accounts\" WHERE \"VideoBannedWhen\" IS NOT NULL").SingleAsync();
        Assert.Equal(0, banned);
    }

    [PostgresFact]
    public async Task ConvertUserToAdmin_ExistingAdmin_ChangesNothing()
    {
        var admin = await TestAccounts.AddAdminAsync(db, "root");
        var user = await TestAccounts.AddUserAsync(db, "octocat");
        var userMetrics = await db.Metrics.CountAsync();

        await new PostgresAccountTypeConverter(db).ConvertUserToAdminAsync(admin.Id);
        db.ChangeTracker.Clear();

        Assert.IsType<Admin>(await db.Accounts.SingleAsync(account => account.Id == admin.Id));
        Assert.IsType<User>(await db.Accounts.SingleAsync(account => account.Id == user.Id));
        Assert.Equal(userMetrics, await db.Metrics.CountAsync());
    }

    [PostgresFact]
    public async Task ConvertUserToAdmin_MissingId_ChangesNothing()
    {
        var user = await TestAccounts.AddUserAsync(db, "octocat");

        await new PostgresAccountTypeConverter(db).ConvertUserToAdminAsync(user.Id + 100);
        db.ChangeTracker.Clear();

        Assert.IsType<User>(await db.Accounts.SingleAsync(account => account.Id == user.Id));
        Assert.Equal(1, await db.Metrics.CountAsync());
    }
}
