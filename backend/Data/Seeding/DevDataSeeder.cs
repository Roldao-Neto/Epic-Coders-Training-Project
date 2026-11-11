using backend.Authorization;
using backend.Configuration;
using backend.Contracts;
using backend.Models;
using backend.Services;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace backend.Data.Seeding;

public class DevDataSeeder(AppDbContext db, IOptions<QuestionLimitsOptions> questionLimits, ILogger<DevDataSeeder> logger)
{
    private static readonly string SeedEmailSuffix = $"@{DevSeedData.EmailDomain}";

    public async Task<DevSeedResult> SeedAsync(CancellationToken cancellationToken = default)
    {
        var accounts = db.Set<Account>();

        if (await accounts.AnyAsync(account => account.Email == DevSeedData.MarkerEmail, cancellationToken))
        {
            logger.LogInformation("Dev seed data already present; skipped");
            return DevSeedResult.AlreadySeeded;
        }

        if (await accounts.AnyAsync(account => DevSeedData.Usernames.Contains(account.Username) || account.Email.EndsWith(SeedEmailSuffix), cancellationToken))
        {
            logger.LogWarning("Dev seed data skipped: seed usernames or emails already exist without the seed marker");
            return DevSeedResult.SkippedCollision;
        }

        // InMemory has no transactions.
        await using var transaction = db.Database.IsRelational()
            ? await db.Database.BeginTransactionAsync(cancellationToken)
            : null;

        var seededAccounts = await InsertAccountsAsync(cancellationToken);
        var content = await SeedContentAsync(seededAccounts, cancellationToken);

        if (transaction is not null)
            await transaction.CommitAsync(cancellationToken);

        logger.LogInformation(
            "Dev seed data created: videoRoadmapId={VideoRoadmapId} commentVideoId={CommentVideoId} linkVideoId={LinkVideoId} otherTeamId={OtherTeamId} otherStudyGroupId={OtherStudyGroupId} banUserId={BanUserId} profileUserId={ProfileUserId}",
            content.RoadmapId, content.JudgeVideoId, content.ComplexityVideoId, content.TeamId, content.StudyGroupId, content.EvaAccountId, content.AnaAccountId);

        return DevSeedResult.Seeded;
    }

    private async Task<IReadOnlyList<Account>> InsertAccountsAsync(CancellationToken cancellationToken)
    {
        var admin = NewAdmin(DevSeedData.AdminUsername);
        var users = DevSeedData.Usernames
            .Where(username => username != DevSeedData.AdminUsername)
            .Select(NewUser)
            .ToList();

        db.Admins.Add(admin);
        db.Users.AddRange(users);
        await db.SaveChangesAsync(cancellationToken);

        return [admin, .. users];
    }

    private static Admin NewAdmin(string username) => new()
    {
        Username = username,
        Email = DevSeedData.EmailOf(username),
        CreationDate = DateTime.UtcNow
    };

    private static User NewUser(string username) => new()
    {
        Username = username,
        Email = DevSeedData.EmailOf(username),
        CreationDate = DateTime.UtcNow,
        Metrics = new Metric()
    };

    private async Task<SeededContent> SeedContentAsync(IReadOnlyList<Account> accounts, CancellationToken cancellationToken)
    {
        var roadmapService = new RoadmapService(db);
        var videoService = new VideoService(db);
        var questionService = new QuestionService(db, questionLimits);
        var teamService = new TeamService(db);
        var studyGroupService = new StudyGroupService(db);
        var commentService = new CommentService(db);
        var moderationService = new UserModerationService(db);

        var admin = ViewerOf(accounts, DevSeedData.AdminUsername);
        var ana = ViewerOf(accounts, DevSeedData.Ana);
        var beatriz = ViewerOf(accounts, DevSeedData.Beatriz);
        var carla = ViewerOf(accounts, DevSeedData.Carla);
        var diego = ViewerOf(accounts, DevSeedData.Diego);
        var eva = ViewerOf(accounts, DevSeedData.Eva);

        async Task<Roadmap> CreateRoadmap(string title, bool isOpen, int position, Roadmap? parent = null) =>
            await roadmapService.CreateAsync(new RoadmapRequest(title, isOpen, parent?.Id, position), cancellationToken);

        var intro = await CreateRoadmap(DevSeedData.IntroRoadmap, true, 0);
        var graphs = await CreateRoadmap(DevSeedData.GraphsRoadmap, false, 1);
        var traversal = await CreateRoadmap(DevSeedData.TraversalRoadmap, false, 0, graphs);
        var shortestPaths = await CreateRoadmap(DevSeedData.ShortestPathsRoadmap, true, 1, graphs);
        var dynamicProgramming = await CreateRoadmap(DevSeedData.DynamicProgrammingRoadmap, false, 2);

        async Task<Video> CreateVideo(Viewer author, string title, string slug, int durationSeconds, Roadmap roadmap) =>
            await videoService.CreateAsync(author.AccountId!.Value,
                new VideoCreateRequest($"https://example.com/videos/{slug}", title, durationSeconds, roadmap.Id), cancellationToken);

        var judge = await CreateVideo(admin, DevSeedData.JudgeVideo, "juiz-online", 420, intro);
        var complexity = await CreateVideo(admin, DevSeedData.ComplexityVideo, "complexidade", 780, intro);
        var bfs = await CreateVideo(admin, DevSeedData.BfsVideo, "bfs", 900, traversal);
        var removedVideo = await CreateVideo(admin, DevSeedData.RemovedVideo, "removido", 300, intro);
        await videoService.DeleteAsync(admin, removedVideo.Id, cancellationToken);

        var dijkstra = await CreateVideo(ana, DevSeedData.DijkstraVideo, "dijkstra", 1200, shortestPaths);
        await videoService.ApproveAsync(dijkstra.Id, cancellationToken);
        var fastIo = await CreateVideo(eva, DevSeedData.FastIoVideo, "entrada-saida-rapida", 360, intro);
        await videoService.ApproveAsync(fastIo.Id, cancellationToken);
        var iterativeDfs = await CreateVideo(beatriz, DevSeedData.IterativeDfsVideo, "dfs-iterativa", 840, traversal);
        var knapsack = await CreateVideo(carla, DevSeedData.KnapsackVideo, "mochila", 1500, dynamicProgramming);
        await videoService.RejectAsync(knapsack.Id, new VideoRejectRequest(DevSeedData.KnapsackRejectionReason), cancellationToken);

        async Task<Question> CreateQuestion(Viewer author, string title, bool isExternal, string path, string? solutionPath, Video? video)
        {
            var question = await questionService.CreateAsync(author.AccountId!.Value, new QuestionRequest(title, isExternal, path, solutionPath), cancellationToken);
            if (video is not null)
                await questionService.LinkVideoAsync(author, question.Id, video.Id, cancellationToken);
            return question;
        }

        var sum = await CreateQuestion(admin, DevSeedData.SumQuestion, false, "problems/soma-de-dois/enunciado.pdf", "problems/soma-de-dois/solucao.cpp", judge);
        var watermelon = await CreateQuestion(admin, DevSeedData.WatermelonQuestion, true, "https://codeforces.com/problemset/problem/4/A", null, complexity);
        var gridPath = await CreateQuestion(ana, DevSeedData.GridPathQuestion, false, "problems/menor-caminho/enunciado.pdf", null, bfs);
        var classicDijkstra = await CreateQuestion(admin, DevSeedData.ClassicDijkstraQuestion, true, "https://cses.fi/problemset/task/1671", null, dijkstra);
        var components = await CreateQuestion(beatriz, DevSeedData.ComponentsQuestion, false, "problems/componentes/enunciado.pdf", null, iterativeDfs);
        var removedQuestion = await CreateQuestion(carla, DevSeedData.RemovedQuestion, false, "problems/removida/enunciado.pdf", null, null);
        await questionService.DeleteAsync(carla, removedQuestion.Id, cancellationToken);

        var recursiveTeam = await teamService.CreateAsync(ana.AccountId!.Value, DevSeedData.RecursiveTeam, cancellationToken);
        await teamService.JoinAsync(beatriz.AccountId!.Value, recursiveTeam.Id, cancellationToken);
        var bitwiseTeam = await teamService.CreateAsync(carla.AccountId!.Value, DevSeedData.BitwiseTeam, cancellationToken);
        await teamService.JoinAsync(diego.AccountId!.Value, bitwiseTeam.Id, cancellationToken);
        await teamService.JoinAsync(eva.AccountId!.Value, bitwiseTeam.Id, cancellationToken);

        var graphGroup = await studyGroupService.CreateAsync(diego.AccountId!.Value, DevSeedData.GraphStudyGroup, cancellationToken);
        await studyGroupService.JoinAsync(ana.AccountId!.Value, graphGroup.Id, cancellationToken);
        await studyGroupService.JoinAsync(carla.AccountId!.Value, graphGroup.Id, cancellationToken);
        var oldGroup = await studyGroupService.CreateAsync(eva.AccountId!.Value, DevSeedData.OldStudyGroup, cancellationToken);
        await studyGroupService.DisbandAsync(eva.AccountId!.Value, oldGroup.Id, cancellationToken);

        // After the teams exist, so team metrics count the attempts.
        async Task Attempt(Viewer user, Question question, params Verdict[] verdicts)
        {
            foreach (var verdict in verdicts)
                await questionService.RecordAttemptAsync(user.AccountId!.Value, question.Id, verdict, cancellationToken);
        }

        await Attempt(ana, sum, Verdict.WrongAnswer, Verdict.Accepted);
        await Attempt(ana, gridPath, Verdict.TimeLimit);
        await Attempt(beatriz, sum, Verdict.Accepted);
        await Attempt(beatriz, watermelon, Verdict.CompilationError, Verdict.WrongAnswer);
        await Attempt(carla, watermelon, Verdict.Accepted);
        await Attempt(carla, classicDijkstra, Verdict.RuntimeError);
        await Attempt(diego, classicDijkstra, Verdict.MemoryLimit, Verdict.Accepted);
        await Attempt(eva, sum, Verdict.Accepted);

        await questionService.LikeAsync(ana.AccountId!.Value, sum.Id, cancellationToken);
        await questionService.LikeAsync(beatriz.AccountId!.Value, sum.Id, cancellationToken);
        await questionService.LikeAsync(carla.AccountId!.Value, sum.Id, cancellationToken);
        await questionService.DislikeAsync(diego.AccountId!.Value, sum.Id, cancellationToken);
        await questionService.LikeAsync(ana.AccountId!.Value, watermelon.Id, cancellationToken);

        await videoService.LikeAsync(ana, judge.Id, cancellationToken);
        await videoService.LikeAsync(beatriz, judge.Id, cancellationToken);
        await videoService.DislikeAsync(carla, complexity.Id, cancellationToken);

        var difference = await commentService.CreateAsync(ana, judge.Id, "Qual a diferença entre TLE e MLE?", cancellationToken);
        var answer = await commentService.ReplyAsync(admin, difference.Id, "TLE é limite de tempo; MLE é limite de memória.", cancellationToken);
        await commentService.ReplyAsync(ana, answer.Id, "Valeu!", cancellationToken);
        var offTopic = await commentService.CreateAsync(beatriz, judge.Id, "Comentário fora do tema", cancellationToken);
        await commentService.ReplyAsync(carla, offTopic.Id, "Concordo, fora do tema.", cancellationToken);
        await commentService.DeleteAsync(admin, offTopic.Id, cancellationToken);
        var negativeWeights = await commentService.CreateAsync(diego, dijkstra.Id, "Funciona com pesos negativos?", cancellationToken);
        await commentService.ReplyAsync(ana, negativeWeights.Id, "Não, use Bellman-Ford.", cancellationToken);

        // After her upload, which a ban would block.
        await moderationService.BanFromVideosAsync(eva.AccountId!.Value, cancellationToken);

        return new SeededContent(intro.Id, judge.Id, complexity.Id, recursiveTeam.Id, graphGroup.Id, ana.AccountId!.Value, eva.AccountId!.Value);
    }

    private static Viewer ViewerOf(IReadOnlyList<Account> accounts, string username)
    {
        var account = accounts.Single(candidate => candidate.Username == username);
        return new Viewer(account.Id, account is Admin);
    }

    private sealed record SeededContent(int RoadmapId, int JudgeVideoId, int ComplexityVideoId, int TeamId, int StudyGroupId, int AnaAccountId, int EvaAccountId);
}
