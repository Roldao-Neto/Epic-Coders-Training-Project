using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class UserProfileServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Get_AfterAttempts_ReturnsMetricsAndSolvedTriedLists()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var solved = await AddQuestionAsync(db, "Solved");
        var tried = await AddQuestionAsync(db, "Tried");
        var questions = new QuestionService(db, TestLimits.Default);
        await questions.RecordAttemptAsync(user.Id, solved.Id, Verdict.Accepted);
        await questions.RecordAttemptAsync(user.Id, tried.Id, Verdict.WrongAnswer);

        var profile = UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id));

        Assert.Equal("alice", profile.Username);
        Assert.Equal(2, profile.Metrics.Attempts);
        Assert.Equal(1, profile.Metrics.Accepted);
        Assert.Equal(1, profile.Metrics.WrongAnswer);
        Assert.Equal(solved.Id, Assert.Single(profile.Solved).Id);
        var triedEntry = Assert.Single(profile.Tried);
        Assert.Equal("Tried", triedEntry.Title);
        Assert.Equal(Verdict.WrongAnswer, triedEntry.LastVerdict);
        Assert.Null(profile.TeamId);
    }

    [Fact]
    public async Task Get_ListsAreOrderedByIdAndHideDeletedQuestions()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var first = await AddQuestionAsync(db, "First");
        var second = await AddQuestionAsync(db, "Second");
        var deleted = await AddQuestionAsync(db, "Deleted");
        var questions = new QuestionService(db, TestLimits.Default);
        foreach (var question in new[] { second, deleted, first })
            await questions.RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted);
        deleted.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        var profile = UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id));

        Assert.Equal([first.Id, second.Id], profile.Solved.Select(question => question.Id));
    }

    [Fact]
    public async Task Get_TriedListsLastVerdictOrderedAndHidesDeletedQuestions()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var legacy = await AddQuestionAsync(db, "Legacy");
        var recent = await AddQuestionAsync(db, "Recent");
        var deleted = await AddQuestionAsync(db, "Deleted");
        user.QuestionTried.Add(new QuestionTried { User = user, Question = legacy });
        await db.SaveChangesAsync();
        var questions = new QuestionService(db, TestLimits.Default);
        await questions.RecordAttemptAsync(user.Id, recent.Id, Verdict.MemoryLimit);
        await questions.RecordAttemptAsync(user.Id, deleted.Id, Verdict.WrongAnswer);
        deleted.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        await using var reader = CreateDatabase();
        var profile = UserProfileResponse.From(await new UserProfileService(reader).GetAsync(user.Id));

        Assert.Equal(
            [new TriedQuestionResponse(legacy.Id, "Legacy", null), new TriedQuestionResponse(recent.Id, "Recent", Verdict.MemoryLimit)],
            profile.Tried);
    }

    [Fact]
    public async Task Get_ExposesActiveTeamOnly()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var team = await new TeamService(db).CreateAsync(user.Id, "Alpha");

        var profile = UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id));
        Assert.Equal(team.Id, profile.TeamId);

        team.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();
        Assert.Null(UserProfileResponse.From(await new UserProfileService(db).GetAsync(user.Id)).TeamId);
    }

    [Fact]
    public async Task Get_MissingDeactivatedOrAdmin_ThrowsNotFound()
    {
        await using var db = CreateDatabase();
        var deactivated = await AddUserAsync(db, "gone");
        deactivated.DeletedWhen = DateTime.UtcNow;
        var admin = await AddAdminAsync(db, "boss");
        await db.SaveChangesAsync();
        var service = new UserProfileService(db);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(999));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(deactivated.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(admin.Id));
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
