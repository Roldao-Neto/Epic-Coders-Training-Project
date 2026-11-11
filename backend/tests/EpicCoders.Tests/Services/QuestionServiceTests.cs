using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Services;

public class QuestionServiceTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    private static readonly Viewer Admin = new(null, true);

    private static async Task<int> AuthorIdAsync(AppDbContext db) =>
        (await db.Users.SingleOrDefaultAsync(user => user.Username == "author"))?.Id
        ?? (await AddUserAsync(db, "author")).Id;

    private static QuestionRequest Internal(string title = "Two Sum") => new(title, false, "questions/two-sum.md", null);

    private static QuestionRequest External(string path = "https://example.com/p/1") => new("Two Sum", true, path, null);

    [Fact]
    public async Task Create_StoresTrimmedFieldsWithFreshMetricAndNoReactions()
    {
        await using var db = CreateDatabase();

        var question = await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), 
            new("  Two Sum  ", false, "  questions/two-sum.md ", "   "));

        Assert.Equal("Two Sum", question.Title);
        Assert.Equal("questions/two-sum.md", question.QuestionPath);
        Assert.Null(question.SolutionPath);
        Assert.NotNull(question.Metric);
        Assert.Equal(0, question.Metric.N_Attempts);
        Assert.Empty(question.Likes);
        Assert.Empty(question.Dislikes);
        Assert.Null(question.DeletedWhen);
    }

    [Fact]
    public async Task Create_ExternalWithHttpsUrl_Succeeds()
    {
        await using var db = CreateDatabase();

        var question = await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), External());

        Assert.True(question.IsExternal);
    }

    [Fact]
    public async Task GetMetrics_ReflectsAttempts()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await TestContent.AddQuestionAsync(db);
        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted);

        var metrics = await new QuestionService(db, TestLimits.Default).GetMetricsAsync(question.Id);

        Assert.Equal(1, metrics.N_Attempts);
        Assert.Equal(1, metrics.N_Accepted);
    }

    [Fact]
    public async Task GetMetrics_WhenDeletedOrMissing_Throws()
    {
        await using var db = CreateDatabase();
        var question = await TestContent.AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);
        await service.DeleteAsync(Admin, question.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetMetricsAsync(question.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetMetricsAsync(999));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankTitle_Throws(string title)
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(async () => await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), Internal(title)));
    }

    [Theory]
    [InlineData("questions/two-sum")]
    [InlineData("/questions/two-sum")]
    [InlineData("ftp://example.com/p")]
    [InlineData("")]
    public async Task Create_ExternalWithBadPath_Throws(string path)
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(async () => await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), External(path)));
    }

    [Theory]
    [InlineData(true, "javascript:alert(1)")]
    [InlineData(true, "questions/s.md")]
    [InlineData(false, "https://example.com/s")]
    [InlineData(false, "../s.md")]
    [InlineData(false, "a/../../s.md")]
    public async Task Create_WithInvalidSolutionPath_Throws(bool isExternal, string solutionPath)
    {
        await using var db = CreateDatabase();
        var path = isExternal ? "https://example.com/p/1" : "questions/a.md";

        await Assert.ThrowsAsync<InvalidInputException>(async () =>
            await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), new QuestionRequest("Two Sum", isExternal, path, solutionPath)));
    }

    [Theory]
    [InlineData("../a.md")]
    [InlineData("a/../b.md")]
    public async Task Create_InternalWithDotDotSegment_Throws(string path)
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(async () => await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), new QuestionRequest("Two Sum", false, path, null)));
    }

    [Theory]
    [InlineData("https://example.com/p/1")]
    [InlineData("file:///etc/passwd")]
    public async Task Create_InternalWithAbsoluteUri_Throws(string path)
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<InvalidInputException>(
            async () => await new QuestionService(db, TestLimits.Default).CreateAsync(await AuthorIdAsync(db), new("Two Sum", false, path, null)));
    }

    [Theory]
    [InlineData("abcde", false)]
    [InlineData("abcdef", true)]
    [InlineData("  abcde  ", false)]
    public async Task Create_TitleAgainstLimit(string title, bool throws)
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Question(5, 30));

        if (throws)
            await Assert.ThrowsAsync<InvalidInputException>(async () => await service.CreateAsync(await AuthorIdAsync(db), Internal(title)));
        else
            Assert.Equal("abcde", (await service.CreateAsync(await AuthorIdAsync(db), Internal(title))).Title);
    }

    [Fact]
    public async Task Create_PathAndSolutionPathAgainstLimit()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Question(5, 30));
        var longPath = new string('a', 31);
        var okPath = new string('a', 30);

        await Assert.ThrowsAsync<InvalidInputException>(async () => await service.CreateAsync(await AuthorIdAsync(db), new("Sum", false, longPath, null)));
        await Assert.ThrowsAsync<InvalidInputException>(async () => await service.CreateAsync(await AuthorIdAsync(db), new("Sum", false, okPath, longPath)));
        var created = await service.CreateAsync(await AuthorIdAsync(db), new("Sum", false, okPath, okPath));
        Assert.Equal(okPath, created.QuestionPath);
    }

    [Fact]
    public async Task List_ReturnsActiveQuestionsOrderedById()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var first = await service.CreateAsync(await AuthorIdAsync(db), Internal("First"));
        var removed = await service.CreateAsync(await AuthorIdAsync(db), Internal("Removed"));
        var last = await service.CreateAsync(await AuthorIdAsync(db), Internal("Last"));
        await service.DeleteAsync(Admin, removed.Id);

        var questions = await service.ListAsync();

        Assert.Equal([first.Id, last.Id], questions.Select(question => question.Id));
    }

    [Fact]
    public async Task List_ByKind_FiltersAuthoredRecommendedAndLinked()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var authored = await AddQuestionAsync(db, "Authored");
        var recommended = await AddQuestionAsync(db, "Recommended", isExternal: true);
        var linked = await AddQuestionAsync(db, "Linked", video: await AddVideoAsync(db));
        await AddQuestionAsync(db, "Pending", video: await AddVideoAsync(db, status: VideoStatus.Pending));
        await AddQuestionAsync(db, "Deleted video", video: await AddVideoAsync(db, deleted: true));
        await AddQuestionAsync(db, "Deleted linked", deleted: true, video: await AddVideoAsync(db));

        Assert.Equal(authored.Id, (await service.ListAsync(QuestionListKind.Authored)).First().Id);
        Assert.DoesNotContain(recommended.Id, (await service.ListAsync(QuestionListKind.Authored)).Select(question => question.Id));
        Assert.Equal([recommended.Id], (await service.ListAsync(QuestionListKind.Recommended)).Select(question => question.Id));
        Assert.Equal([linked.Id], (await service.ListAsync(QuestionListKind.Linked)).Select(question => question.Id));
    }

    [Fact]
    public async Task List_ByAuthorId_FiltersAndCombinesWithKind()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var mine = await AddUserAsync(db, "mine");
        var other = await AddUserAsync(db, "other");
        var mineInternal = await AddQuestionAsync(db, "A", author: mine);
        var mineExternal = await AddQuestionAsync(db, "B", author: mine, isExternal: true);
        await AddQuestionAsync(db, "C", author: other);
        await AddQuestionAsync(db, "D");

        Assert.Equal([mineInternal.Id, mineExternal.Id], (await service.ListAsync(authorId: mine.Id)).Select(question => question.Id));
        Assert.Equal([mineExternal.Id], (await service.ListAsync(QuestionListKind.Recommended, mine.Id)).Select(question => question.Id));
        Assert.Empty(await service.ListAsync(authorId: 999));
    }

    [Fact]
    public async Task Get_Unknown_Throws()
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<NotFoundException>(() => new QuestionService(db, TestLimits.Default).GetAsync(99));
    }

    [Fact]
    public async Task Get_Deleted_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddQuestionAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new QuestionService(db, TestLimits.Default).GetAsync(deleted.Id));
    }

    [Fact]
    public async Task Update_ReplacesAllFields()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var question = await service.CreateAsync(await AuthorIdAsync(db), new("Old", false, "old.md", "old-solution.md"));

        var updated = await service.UpdateAsync(Admin, question.Id, External("https://example.com/p/2"));

        Assert.Equal("Two Sum", updated.Title);
        Assert.True(updated.IsExternal);
        Assert.Equal("https://example.com/p/2", updated.QuestionPath);
        Assert.Null(updated.SolutionPath);
    }

    [Fact]
    public async Task Update_WithInvalidBody_Throws()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var question = await service.CreateAsync(await AuthorIdAsync(db), Internal());

        await Assert.ThrowsAsync<InvalidInputException>(() => service.UpdateAsync(Admin, question.Id, Internal(" ")));
    }

    [Fact]
    public async Task Update_Deleted_Throws()
    {
        await using var db = CreateDatabase();
        var deleted = await AddQuestionAsync(db, deleted: true);

        await Assert.ThrowsAsync<NotFoundException>(() => new QuestionService(db, TestLimits.Default).UpdateAsync(Admin, deleted.Id, Internal()));
    }

    [Fact]
    public async Task Delete_SetsDeletedWhenAndKeepsRow()
    {
        await using var db = CreateDatabase();
        var service = new QuestionService(db, TestLimits.Default);
        var question = await service.CreateAsync(await AuthorIdAsync(db), Internal());

        await service.DeleteAsync(Admin, question.Id);

        Assert.NotNull((await db.Questions.SingleAsync()).DeletedWhen);
        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(question.Id));
    }

    [Fact]
    public async Task Delete_Unknown_Throws()
    {
        await using var db = CreateDatabase();

        await Assert.ThrowsAsync<NotFoundException>(() => new QuestionService(db, TestLimits.Default).DeleteAsync(Admin, 99));
    }

    [Fact]
    public async Task Response_HidesSoftDeletedVideo()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db);
        var question = await AddQuestionAsync(db, video: video);
        var service = new QuestionService(db, TestLimits.Default);

        Assert.Equal(video.Id, QuestionResponse.From(await service.GetAsync(question.Id)).VideoSolutionId);

        video.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        Assert.Null(QuestionResponse.From(await service.GetAsync(question.Id)).VideoSolutionId);
    }

    [Fact]
    public async Task Like_AddsThenSecondLikeRemoves()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        var liked = await service.LikeAsync(user.Id, question.Id);
        var unliked = await service.LikeAsync(user.Id, question.Id);

        Assert.Equal(new ReactionResponse(1, 0, true, false), liked);
        Assert.Equal(new ReactionResponse(0, 0, false, false), unliked);
    }

    [Fact]
    public async Task Dislike_ReplacesLike()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);
        await service.LikeAsync(other.Id, question.Id);
        await service.LikeAsync(user.Id, question.Id);

        var state = await service.DislikeAsync(user.Id, question.Id);

        Assert.Equal(new ReactionResponse(1, 1, false, true), state);
    }

    [Fact]
    public async Task Like_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var question = await AddQuestionAsync(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => new QuestionService(db, TestLimits.Default).LikeAsync(admin.Id, question.Id));
        await Assert.ThrowsAsync<ForbiddenException>(() => new QuestionService(db, TestLimits.Default).DislikeAsync(admin.Id, question.Id));
    }

    [Fact]
    public async Task Like_OfDeletedOrUnknownQuestion_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var deleted = await AddQuestionAsync(db, deleted: true);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<NotFoundException>(() => service.LikeAsync(user.Id, deleted.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DislikeAsync(user.Id, 999));
    }

    [Theory]
    [InlineData(Verdict.Accepted)]
    [InlineData(Verdict.WrongAnswer)]
    [InlineData(Verdict.TimeLimit)]
    [InlineData(Verdict.MemoryLimit)]
    [InlineData(Verdict.RuntimeError)]
    [InlineData(Verdict.CompilationError)]
    [InlineData(Verdict.IdlenessLimitExceeded)]
    [InlineData(Verdict.SecurityViolation)]
    public async Task Attempt_IncrementsVerdictCounterOnUserAndQuestion(Verdict verdict)
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);

        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(user.Id, question.Id, verdict);

        foreach (var metric in new[] { user.Metrics, question.Metric })
        {
            Assert.Equal(1, metric.N_Attempts);
            Assert.Equal(1, Counter(metric, verdict));
            Assert.Equal(1, AllCounters(metric).Sum() - metric.N_Attempts);
        }
    }

    [Fact]
    public async Task Attempt_UpdatesTeamMetricOnlyWithActiveTeam()
    {
        await using var db = CreateDatabase();
        var member = await AddUserAsync(db, "alice");
        var loner = await AddUserAsync(db, "bob");
        var question = await AddQuestionAsync(db);
        var team = new Team { Name = "Team", Creator = member, Manager = member, Metrics = new Metric(), Members = [member] };
        member.Team = team;
        db.Teams.Add(team);
        await db.SaveChangesAsync();
        var service = new QuestionService(db, TestLimits.Default);

        await service.RecordAttemptAsync(loner.Id, question.Id, Verdict.WrongAnswer);
        Assert.Equal(0, team.Metrics.N_Attempts);

        await service.RecordAttemptAsync(member.Id, question.Id, Verdict.WrongAnswer);
        Assert.Equal(1, team.Metrics.N_Attempts);
        Assert.Equal(1, team.Metrics.N_WrongAnswer);
    }

    [Fact]
    public async Task Attempt_TransitionsBetweenTriedAndSolved()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        Assert.Equal(new AttemptResponse(false, true), await service.RecordAttemptAsync(user.Id, question.Id, Verdict.WrongAnswer));
        Assert.Equal(new AttemptResponse(false, true), await service.RecordAttemptAsync(user.Id, question.Id, Verdict.TimeLimit));
        Assert.Equal(new AttemptResponse(true, false), await service.RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted));
        Assert.Equal(new AttemptResponse(true, false), await service.RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted));
        Assert.Equal(new AttemptResponse(true, false), await service.RecordAttemptAsync(user.Id, question.Id, Verdict.WrongAnswer));

        var stored = await db.Users.Include(u => u.QuestionSolved).Include(u => u.QuestionTried).SingleAsync(u => u.Id == user.Id);
        Assert.Single(stored.QuestionSolved);
        Assert.Empty(stored.QuestionTried);
        Assert.Equal(5, user.Metrics.N_Attempts);
    }

    public static TheoryData<Verdict> NonAcceptedVerdicts => [.. Enum.GetValues<Verdict>().Where(verdict => verdict != Verdict.Accepted)];

    [Theory]
    [MemberData(nameof(NonAcceptedVerdicts))]
    public async Task Attempt_NonAccepted_StoresVerdictOnTriedRow(Verdict verdict)
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);

        await new QuestionService(db, TestLimits.Default).RecordAttemptAsync(user.Id, question.Id, verdict);

        var tried = Assert.Single(await StoredTriedAsync(user.Id));
        Assert.Equal(question.Id, tried.Question.Id);
        Assert.Equal(verdict, tried.LastVerdict);
    }

    [Fact]
    public async Task Attempt_LaterNonAccepted_OverwritesLastVerdict()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.WrongAnswer);
        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.TimeLimit);

        Assert.Equal(Verdict.TimeLimit, Assert.Single(await StoredTriedAsync(user.Id)).LastVerdict);
    }

    [Fact]
    public async Task Attempt_Accepted_DeletesTriedRow()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.WrongAnswer);
        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted);

        Assert.Empty(await StoredTriedAsync(user.Id));
    }

    [Fact]
    public async Task Attempt_NonAcceptedOnSolved_CreatesNoTriedRow()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.Accepted);
        await service.RecordAttemptAsync(user.Id, question.Id, Verdict.WrongAnswer);

        Assert.Empty(await StoredTriedAsync(user.Id));
    }

    [Fact]
    public async Task Attempt_ByAdmin_Throws()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");
        var question = await AddQuestionAsync(db);

        await Assert.ThrowsAsync<ForbiddenException>(() => new QuestionService(db, TestLimits.Default).RecordAttemptAsync(admin.Id, question.Id, Verdict.Accepted));
    }

    [Fact]
    public async Task Attempt_OnDeletedOrUnknownQuestion_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var deleted = await AddQuestionAsync(db, deleted: true);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<NotFoundException>(() => service.RecordAttemptAsync(user.Id, deleted.Id, Verdict.Accepted));
        await Assert.ThrowsAsync<NotFoundException>(() => service.RecordAttemptAsync(user.Id, 999, Verdict.Accepted));
    }

    private static int[] AllCounters(Metric metric) =>
    [
        metric.N_Attempts, metric.N_Accepted, metric.N_WrongAnswer, metric.N_TimeLimit, metric.N_MemoryLimit,
        metric.N_RuntimeError, metric.N_CompilationError, metric.N_IdlenessLimitExceeded, metric.N_SecurityViolation
    ];

    private static int Counter(Metric metric, Verdict verdict) => verdict switch
    {
        Verdict.Accepted => metric.N_Accepted,
        Verdict.WrongAnswer => metric.N_WrongAnswer,
        Verdict.TimeLimit => metric.N_TimeLimit,
        Verdict.MemoryLimit => metric.N_MemoryLimit,
        Verdict.RuntimeError => metric.N_RuntimeError,
        Verdict.CompilationError => metric.N_CompilationError,
        Verdict.IdlenessLimitExceeded => metric.N_IdlenessLimitExceeded,
        _ => metric.N_SecurityViolation
    };

    [Fact]
    public async Task LinkVideo_SetsAndClearsTheVideoSolution()
    {
        await using var db = CreateDatabase();
        var question = await AddQuestionAsync(db);
        var video = await AddVideoAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        var linked = await service.LinkVideoAsync(Admin, question.Id, video.Id);
        Assert.Equal(video.Id, QuestionResponse.From(linked).VideoSolutionId);

        var unlinked = await service.LinkVideoAsync(Admin, question.Id, null);
        Assert.Null(QuestionResponse.From(unlinked).VideoSolutionId);
    }

    [Fact]
    public async Task LinkVideo_WithMissingOrDeletedVideoOrQuestion_ThrowsNotFound()
    {
        await using var db = CreateDatabase();
        var question = await AddQuestionAsync(db);
        var deletedVideo = await AddVideoAsync(db, deleted: true);
        var deletedQuestion = await AddQuestionAsync(db, deleted: true);
        var video = await AddVideoAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<NotFoundException>(() => service.LinkVideoAsync(Admin, question.Id, deletedVideo.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.LinkVideoAsync(Admin, question.Id, 999));
        await Assert.ThrowsAsync<NotFoundException>(() => service.LinkVideoAsync(Admin, deletedQuestion.Id, video.Id));
        await Assert.ThrowsAsync<NotFoundException>(() => service.LinkVideoAsync(Admin, 999, null));
    }

    [Fact]
    public async Task Response_HidesVideoSoftDeletedAfterLinking()
    {
        await using var db = CreateDatabase();
        var question = await AddQuestionAsync(db);
        var video = await AddVideoAsync(db);
        var service = new QuestionService(db, TestLimits.Default);
        await service.LinkVideoAsync(Admin, question.Id, video.Id);

        video.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();

        Assert.Null(QuestionResponse.From(await service.GetAsync(question.Id)).VideoSolutionId);
    }

    [Fact]
    public async Task Create_ByUser_SetsAuthor()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");

        var question = await new QuestionService(db, TestLimits.Default).CreateAsync(user.Id, Internal());

        Assert.Equal(user.Id, question.Author!.Id);
        Assert.Equal(user.Id, QuestionResponse.From(question).AuthorId);
    }

    [Fact]
    public async Task Create_ByAdmin_SetsAuthor()
    {
        await using var db = CreateDatabase();
        var admin = await AddAdminAsync(db, "root");

        var question = await new QuestionService(db, TestLimits.Default).CreateAsync(admin.Id, Internal());

        Assert.Equal(admin.Id, question.Author!.Id);
    }

    [Fact]
    public async Task Create_ByUnknownOrDeactivatedAccount_Throws()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        user.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync();
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.CreateAsync(user.Id, Internal()));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.CreateAsync(999, Internal()));
    }

    [Fact]
    public async Task Update_ByAuthorOrAdmin_Succeeds()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db, author: author);
        var service = new QuestionService(db, TestLimits.Default);

        Assert.Equal("Mine", (await service.UpdateAsync(new(author.Id, false), question.Id, Internal("Mine"))).Title);
        Assert.Equal("Admin", (await service.UpdateAsync(new(999, true), question.Id, Internal("Admin"))).Title);
    }

    [Fact]
    public async Task Update_ByOtherUser_Throws()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var question = await AddQuestionAsync(db, author: author);

        await Assert.ThrowsAsync<ForbiddenException>(
            () => new QuestionService(db, TestLimits.Default).UpdateAsync(new(other.Id, false), question.Id, Internal()));
    }

    [Fact]
    public async Task AuthorlessQuestion_UserCannotUpdate_AdminCan()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "alice");
        var question = await AddQuestionAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.UpdateAsync(new(user.Id, false), question.Id, Internal()));
        await Assert.ThrowsAsync<ForbiddenException>(() => service.UpdateAsync(Viewer.Anonymous, question.Id, Internal()));
        Assert.Equal("Admin", (await service.UpdateAsync(Admin, question.Id, Internal("Admin"))).Title);
    }

    [Fact]
    public async Task Delete_ByAuthorOrAdmin_Succeeds_ByOtherUserThrows()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var first = await AddQuestionAsync(db, author: author);
        var second = await AddQuestionAsync(db, author: author);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.DeleteAsync(new(other.Id, false), first.Id));
        await service.DeleteAsync(new(author.Id, false), first.Id);
        await service.DeleteAsync(Admin, second.Id);

        Assert.Empty(await service.ListAsync());
    }

    [Fact]
    public async Task LinkVideo_ByNonAuthorUser_Throws_ByAuthorOrAdminSucceeds()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var question = await AddQuestionAsync(db, author: author);
        var video = await AddVideoAsync(db);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<ForbiddenException>(() => service.LinkVideoAsync(new(other.Id, false), question.Id, video.Id));
        Assert.Equal(video.Id, (await service.LinkVideoAsync(new(author.Id, false), question.Id, video.Id)).VideoSolution!.Id);
        Assert.Null((await service.LinkVideoAsync(Admin, question.Id, null)).VideoSolution);
    }

    [Fact]
    public async Task Response_HidesVideoSolutionUnlessApproved()
    {
        await using var db = CreateDatabase();
        var video = await AddVideoAsync(db, status: VideoStatus.Pending);
        var question = await AddQuestionAsync(db, video: video);
        var service = new QuestionService(db, TestLimits.Default);

        Assert.Null(QuestionResponse.From(await service.GetAsync(question.Id)).VideoSolutionId);

        video.Status = VideoStatus.Approved;
        await db.SaveChangesAsync();

        Assert.Equal(video.Id, QuestionResponse.From(await service.GetAsync(question.Id)).VideoSolutionId);
    }

    [Fact]
    public async Task LinkVideo_OfVideoHiddenFromCaller_ThrowsNotFound()
    {
        await using var db = CreateDatabase();
        var author = await AddUserAsync(db, "alice");
        var other = await AddUserAsync(db, "bob");
        var question = await AddQuestionAsync(db, author: author);
        var pending = await AddVideoAsync(db, author: other, status: VideoStatus.Pending);
        var service = new QuestionService(db, TestLimits.Default);

        await Assert.ThrowsAsync<NotFoundException>(() => service.LinkVideoAsync(new(author.Id, false), question.Id, pending.Id));
        Assert.Equal(pending.Id, (await service.LinkVideoAsync(Admin, question.Id, pending.Id)).VideoSolution!.Id);
    }

    [Fact]
    public async Task GetListAndVideoQuestions_AuthorUsername_IsAuthorsUsernameForAnyAccountAndNullWithoutAuthor()
    {
        int videoId;
        List<(int QuestionId, string? Username)> expected;
        await using (var seed = CreateDatabase())
        {
            var (user, admin, deactivated) = await AddAuthorOfEachKindAsync(seed);
            var video = await AddVideoAsync(seed);
            videoId = video.Id;
            expected =
            [
                ((await AddQuestionAsync(seed, author: user, video: video)).Id, "author-user"),
                ((await AddQuestionAsync(seed, author: admin, video: video)).Id, "author-admin"),
                ((await AddQuestionAsync(seed, author: deactivated, video: video)).Id, "author-gone"),
                ((await AddQuestionAsync(seed, video: video)).Id, null)
            ];
        }

        foreach (var (questionId, username) in expected)
        {
            await using var db = CreateDatabase();
            var response = QuestionResponse.From(await new QuestionService(db, TestLimits.Default).GetAsync(questionId));
            Assert.Equal(username, response.AuthorUsername);
        }
        await using var listDb = CreateDatabase();
        var listed = (await new QuestionService(listDb, TestLimits.Default).ListAsync()).Select(QuestionResponse.From).ToList();
        Assert.Equal(expected, listed.Select(question => (question.Id, question.AuthorUsername)));
        Assert.Null(listed.Last().AuthorId);
        await using var videoDb = CreateDatabase();
        var videoQuestions = (await new VideoService(videoDb).ListQuestionsAsync(Admin, videoId)).Select(QuestionResponse.From);
        Assert.Equal(expected, videoQuestions.Select(question => (question.Id, question.AuthorUsername)));
    }

    private async Task<List<QuestionTried>> StoredTriedAsync(int userId)
    {
        await using var reader = CreateDatabase();
        var user = await reader.Users.Include(user => user.QuestionTried).ThenInclude(tried => tried.Question)
            .SingleAsync(user => user.Id == userId);
        return user.QuestionTried;
    }

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
