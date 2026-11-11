using backend.Authorization;
using backend.Contracts;
using backend.Data;
using backend.Data.Seeding;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

using static EpicCoders.Tests.TestAccounts;

namespace EpicCoders.Tests.Services;

public class DevDataSeederTests
{
    private readonly string _databaseName = Guid.NewGuid().ToString();

    [Fact]
    public async Task Seed_OnEmptyDatabase_AddsSixAccountsWithMetrics()
    {
        await using var db = CreateDatabase();

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.Seeded, result);
        var accounts = await db.Set<Account>().Include(account => (account as User)!.Metrics).ToListAsync();
        Assert.Equal(6, accounts.Count);
        Assert.Single(accounts.OfType<Admin>());
        Assert.Equal(5, accounts.OfType<User>().Count());
        Assert.All(accounts.OfType<User>(), user => Assert.NotNull(user.Metrics));
        Assert.All(accounts, account => Assert.EndsWith("@seed.invalid", account.Email));
        Assert.Equal(DevSeedData.Usernames.Order(), accounts.Select(account => account.Username).Order());
    }

    [Fact]
    public async Task Seed_WithExistingAccounts_LeavesThemUnchanged()
    {
        await using var db = CreateDatabase();
        var existing = new List<Account>
        {
            await AddUserAsync(db, "fake-student-1"),
            await AddUserAsync(db, "fake-student-2"),
            await AddAdminAsync(db, "Roldao-Neto")
        };
        var before = existing.Select(Snapshot).ToList();

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.Seeded, result);
        Assert.Equal(9, await db.Set<Account>().CountAsync());
        db.ChangeTracker.Clear();
        var after = await db.Set<Account>().Where(account => before.Select(s => s.Id).Contains(account.Id)).ToListAsync();
        Assert.Equal(before, after.OrderBy(account => account.Id).Select(Snapshot).ToList());
    }

    [Fact]
    public async Task Seed_Twice_SecondRunIsSkipped()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.AlreadySeeded, result);
        Assert.Equal(6, await db.Set<Account>().CountAsync());
    }

    [Fact]
    public async Task Seed_WithSeedUsernameWithoutMarker_SkipsAndAddsNothing()
    {
        await using var db = CreateDatabase();
        await AddUserAsync(db, DevSeedData.Ana);

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.SkippedCollision, result);
        Assert.Equal(1, await db.Set<Account>().CountAsync());
    }

    [Fact]
    public async Task Seed_WithSeedEmailWithoutMarker_SkipsAndAddsNothing()
    {
        await using var db = CreateDatabase();
        var user = await AddUserAsync(db, "someone");
        user.Email = "x@seed.invalid";
        await db.SaveChangesAsync();

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.SkippedCollision, result);
        Assert.Equal(1, await db.Set<Account>().CountAsync());
    }

    [Fact]
    public async Task Seed_CreatesRoadmapTreeWithAccessFlags()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        var roots = await new RoadmapService(db).ListAsync(new Viewer(1, true));
        Assert.Equal(
            [DevSeedData.IntroRoadmap, DevSeedData.GraphsRoadmap, DevSeedData.DynamicProgrammingRoadmap],
            roots.Select(roadmap => roadmap.Title));
        var all = await db.Roadmaps.Include(roadmap => roadmap.Father).ToListAsync();
        var graphChildren = all.Where(roadmap => roadmap.Father?.Title == DevSeedData.GraphsRoadmap).OrderBy(roadmap => roadmap.Position).ToList();
        Assert.Equal([DevSeedData.TraversalRoadmap, DevSeedData.ShortestPathsRoadmap], graphChildren.Select(roadmap => roadmap.Title));
        Assert.Equal(
            [DevSeedData.ShortestPathsRoadmap, DevSeedData.IntroRoadmap],
            all.Where(roadmap => roadmap.IsOpenAccess).Select(roadmap => roadmap.Title).Order());

        var anonymousRoots = await new RoadmapService(db).ListAsync(Viewer.Anonymous);
        Assert.Equal([DevSeedData.IntroRoadmap], anonymousRoots.Select(roadmap => roadmap.Title));
    }

    [Fact]
    public async Task Seed_CreatesVideosWithExpectedStatusesAndAuthors()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        var videos = await db.Videos.Include(video => video.Author).Include(video => video.Roadmap).ToListAsync();
        var active = videos.Where(video => video.DeletedWhen is null).ToList();
        Assert.Equal(8, videos.Count);
        Assert.Equal(5, active.Count(video => video.Status == VideoStatus.Approved));
        Assert.Equal([DevSeedData.IterativeDfsVideo], active.Where(video => video.Status == VideoStatus.Pending).Select(video => video.Title));
        Assert.Equal([DevSeedData.KnapsackVideo], active.Where(video => video.Status == VideoStatus.Rejected).Select(video => video.Title));
        await using (var readDb = CreateDatabase())
        {
            var reasons = await readDb.Videos.Where(video => video.DeletedWhen == null).ToDictionaryAsync(video => video.Title, video => video.RejectionReason);
            Assert.Equal(DevSeedData.KnapsackRejectionReason, reasons[DevSeedData.KnapsackVideo]);
            Assert.All(reasons.Where(entry => entry.Key != DevSeedData.KnapsackVideo), entry => Assert.Null(entry.Value));
        }
        Assert.Equal([DevSeedData.RemovedVideo], videos.Where(video => video.DeletedWhen is not null).Select(video => video.Title));

        string AuthorOf(string title) => videos.Single(video => video.Title == title).Author!.Username;
        Assert.Equal(DevSeedData.AdminUsername, AuthorOf(DevSeedData.JudgeVideo));
        Assert.Equal(DevSeedData.Ana, AuthorOf(DevSeedData.DijkstraVideo));
        Assert.Equal(DevSeedData.Eva, AuthorOf(DevSeedData.FastIoVideo));
        Assert.Equal(DevSeedData.Beatriz, AuthorOf(DevSeedData.IterativeDfsVideo));
        Assert.Equal(DevSeedData.Carla, AuthorOf(DevSeedData.KnapsackVideo));

        var introVideos = videos.Where(video => video.Roadmap!.Title == DevSeedData.IntroRoadmap).OrderBy(video => video.Id).ToList();
        // The soft-deleted video frees its position, so the next upload reuses it.
        Assert.Equal([0, 1, 2, 2], introVideos.Select(video => video.Position));
        Assert.Equal(
            [DevSeedData.JudgeVideo, DevSeedData.ComplexityVideo, DevSeedData.RemovedVideo, DevSeedData.FastIoVideo],
            introVideos.Select(video => video.Title));
    }

    [Fact]
    public async Task Seed_CreatesQuestionsLinkedToVideosWithMetrics()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();
        var service = new QuestionService(db, TestLimits.Default);

        var recommended = await service.ListAsync(QuestionListKind.Recommended);
        Assert.Equal([DevSeedData.WatermelonQuestion, DevSeedData.ClassicDijkstraQuestion], recommended.Select(question => question.Title));

        var linked = (await service.ListAsync(QuestionListKind.Linked)).Select(question => question.Title).ToList();
        Assert.DoesNotContain(DevSeedData.ComponentsQuestion, linked);
        Assert.Equal(4, linked.Count);

        var listed = (await service.ListAsync()).Select(question => question.Title).ToList();
        Assert.DoesNotContain(DevSeedData.RemovedQuestion, listed);
        Assert.Equal(5, listed.Count);

        var questions = await db.Questions.Include(question => question.Metric).ToListAsync();
        Assert.Equal(6, questions.Count);
        Assert.All(questions, question => Assert.NotNull(question.Metric));
    }

    [Fact]
    public async Task Seed_CreatesTeamsWithFreeSlotAndFullTeam()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();
        var service = new TeamService(db);

        var teams = (await service.ListAsync()).ToDictionary(team => team.Name);
        Assert.Equal(2, teams.Count);
        var recursive = teams[DevSeedData.RecursiveTeam];
        var bitwise = teams[DevSeedData.BitwiseTeam];
        Assert.Equal([DevSeedData.Ana, DevSeedData.Beatriz], recursive.Members.Select(member => member.Username).Order());
        Assert.Equal(DevSeedData.Ana, recursive.Creator.Username);
        Assert.Equal(DevSeedData.Ana, recursive.Manager.Username);
        Assert.Equal([DevSeedData.Carla, DevSeedData.Diego, DevSeedData.Eva], bitwise.Members.Select(member => member.Username).Order());
        Assert.Equal(DevSeedData.Carla, bitwise.Creator.Username);
        Assert.Equal(DevSeedData.Carla, bitwise.Manager.Username);

        var newcomer = await AddUserAsync(db, "fake-student-1");
        await Assert.ThrowsAsync<ConflictException>(() => service.JoinAsync(newcomer.Id, bitwise.Id));
        var joined = await service.JoinAsync(newcomer.Id, recursive.Id);
        Assert.Equal(TeamService.MaxMembers, joined.Members.Count);
    }

    [Fact]
    public async Task Seed_CreatesStudyGroupsAndDisbandsTheOldOne()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        var groups = await new StudyGroupService(db).ListAsync();

        var group = Assert.Single(groups);
        Assert.Equal(DevSeedData.GraphStudyGroup, group.Name);
        Assert.Equal(DevSeedData.Diego, group.Creator.Username);
        Assert.Equal([DevSeedData.Ana, DevSeedData.Carla, DevSeedData.Diego], group.Members.Select(member => member.Username).Order());
        Assert.Equal(2, await db.StudyGroups.CountAsync());
    }

    [Fact]
    public async Task Seed_RecordsAttemptsWithConsistentMetrics()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        await using var reader = CreateDatabase();
        var users = await reader.Users
            .Include(user => user.Metrics).Include(user => user.Team).ThenInclude(team => team!.Metrics)
            .Include(user => user.QuestionSolved).Include(user => user.QuestionTried).ThenInclude(tried => tried.Question)
            .ToDictionaryAsync(user => user.Username);
        var ana = users[DevSeedData.Ana];
        Assert.Equal((3, 1, 1, 1), (ana.Metrics.N_Attempts, ana.Metrics.N_Accepted, ana.Metrics.N_WrongAnswer, ana.Metrics.N_TimeLimit));
        Assert.Equal([DevSeedData.SumQuestion], ana.QuestionSolved.Select(question => question.Title));
        Assert.Equal([DevSeedData.GridPathQuestion], ana.QuestionTried.Select(tried => tried.Question.Title));
        Assert.Equal([DevSeedData.WatermelonQuestion], users[DevSeedData.Beatriz].QuestionTried.Select(tried => tried.Question.Title));
        Assert.All(users.Values, user => Assert.Empty(user.QuestionSolved.Intersect(user.QuestionTried.Select(tried => tried.Question))));
        Assert.Equal(Verdict.TimeLimit, Assert.Single(ana.QuestionTried).LastVerdict);
        Assert.Equal(Verdict.WrongAnswer, Assert.Single(users[DevSeedData.Beatriz].QuestionTried).LastVerdict);
        var carlaTried = Assert.Single(users[DevSeedData.Carla].QuestionTried);
        Assert.Equal((DevSeedData.ClassicDijkstraQuestion, Verdict.RuntimeError), (carlaTried.Question.Title, carlaTried.LastVerdict));

        Assert.Equal(6, ana.Team!.Metrics.N_Attempts);
        Assert.Equal(5, users[DevSeedData.Carla].Team!.Metrics.N_Attempts);

        var questions = await db.Questions.Include(question => question.Metric).ToListAsync();
        var sum = questions.Single(question => question.Title == DevSeedData.SumQuestion);
        Assert.Equal((4, 3), (sum.Metric.N_Attempts, sum.Metric.N_Accepted));
        Assert.Equal(users.Values.Sum(user => user.Metrics.N_Attempts), questions.Sum(question => question.Metric.N_Attempts));
    }

    [Fact]
    public async Task Seed_AddsReactions()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();

        var questions = await db.Questions.Include(question => question.Likes).Include(question => question.Dislikes).ToListAsync();
        var sum = questions.Single(question => question.Title == DevSeedData.SumQuestion);
        Assert.Equal((3, 1), (sum.Likes.Count, sum.Dislikes.Count));
        Assert.Single(questions.Single(question => question.Title == DevSeedData.WatermelonQuestion).Likes);

        var videos = await db.Videos.Include(video => video.Likes).Include(video => video.Dislikes).ToListAsync();
        var judge = videos.Single(video => video.Title == DevSeedData.JudgeVideo);
        Assert.Equal((2, 0), (judge.Likes.Count, judge.Dislikes.Count));
        var complexity = videos.Single(video => video.Title == DevSeedData.ComplexityVideo);
        Assert.Equal((0, 1), (complexity.Likes.Count, complexity.Dislikes.Count));
    }

    [Fact]
    public async Task Seed_CreatesThreadedAndDeletedComments()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();
        var admin = await db.Admins.SingleAsync(account => account.Username == DevSeedData.AdminUsername);
        var judgeId = (await db.Videos.SingleAsync(video => video.Title == DevSeedData.JudgeVideo)).Id;

        var thread = await new CommentService(db).ListThreadAsync(ViewerOf(admin), judgeId);

        Assert.Equal(2, thread.Count);
        var deleted = Assert.Single(thread, comment => comment.IsDeleted);
        Assert.Equal(DevSeedData.Beatriz, deleted.AuthorUsername);
        Assert.Single(deleted.Replies);
        var active = Assert.Single(thread, comment => !comment.IsDeleted);
        var reply = Assert.Single(active.Replies);
        Assert.Single(reply.Replies);
        Assert.Equal(7, await db.Comments.CountAsync());
    }

    [Fact]
    public async Task Seed_BansEvaFromVideos()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();
        var eva = await db.Users.SingleAsync(user => user.Username == DevSeedData.Eva);
        var roadmapId = (await db.Roadmaps.FirstAsync()).Id;

        Assert.NotNull(eva.VideoBannedWhen);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            new VideoService(db).CreateAsync(eva.Id, new VideoCreateRequest("https://example.com/videos/x", "x", 60, roadmapId)));
    }

    [Fact]
    public async Task Seed_SecondRun_ChangesNoTableCount()
    {
        await using var db = CreateDatabase();
        await NewSeeder(db).SeedAsync();
        var before = await CountsAsync(db);

        var result = await NewSeeder(db).SeedAsync();

        Assert.Equal(DevSeedResult.AlreadySeeded, result);
        Assert.Equal(before, await CountsAsync(db));
    }

    private static async Task<int[]> CountsAsync(AppDbContext db) =>
    [
        await db.Set<Account>().CountAsync(), await db.Roadmaps.CountAsync(), await db.Videos.CountAsync(),
        await db.Questions.CountAsync(), await db.Teams.CountAsync(), await db.StudyGroups.CountAsync(),
        await db.Comments.CountAsync(), await db.Set<Metric>().CountAsync()
    ];

    private static (int Id, string Username, string Email, DateTime CreationDate, DateTime? LastLogin, Type Type) Snapshot(Account account) =>
        (account.Id, account.Username, account.Email, account.CreationDate, account.LastLogin, account.GetType());

    private static DevDataSeeder NewSeeder(AppDbContext db) =>
        new(db, TestLimits.Default, NullLogger<DevDataSeeder>.Instance);

    private AppDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(_databaseName)
            .Options);
}
