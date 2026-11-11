using System.Text.RegularExpressions;

using backend.Authorization;
using backend.Configuration;
using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace backend.Services;

public partial class QuestionService(AppDbContext db, IOptions<QuestionLimitsOptions> limits)
{
    public async Task<Question> CreateAsync(int callerId, QuestionRequest request, CancellationToken cancellationToken = default)
    {
        var author = await db.Accounts.SingleOrDefaultAsync(account => account.Id == callerId && account.DeletedWhen == null, cancellationToken)
            ?? throw new ForbiddenException("Only active accounts can create questions.");
        var question = new Question
        {
            Title = string.Empty,
            IsExternal = request.IsExternal,
            QuestionPath = string.Empty,
            Author = author,
            Metric = new Metric(),
            Likes = [],
            Dislikes = []
        };
        Apply(question, request);

        db.Questions.Add(question);
        await db.SaveChangesAsync(cancellationToken);
        return question;
    }

    public async Task<List<Question>> ListAsync(QuestionListKind? kind = null, int? authorId = null, CancellationToken cancellationToken = default)
    {
        var query = ActiveQuestions();
        query = kind switch
        {
            QuestionListKind.Authored => query.Where(question => !question.IsExternal),
            QuestionListKind.Recommended => query.Where(question => question.IsExternal),
            QuestionListKind.Linked => query.Where(question => question.VideoSolution != null && question.VideoSolution.DeletedWhen == null
                && question.VideoSolution.Status == VideoStatus.Approved),
            _ => query
        };
        if (authorId is not null)
        {
            query = query.Where(question => question.Author != null && question.Author.Id == authorId);
        }
        return await query.OrderBy(question => question.Id).ToListAsync(cancellationToken);
    }

    public async Task<Question> GetAsync(int questionId, CancellationToken cancellationToken = default) =>
        await ActiveQuestions().SingleOrDefaultAsync(question => question.Id == questionId, cancellationToken)
        ?? throw new NotFoundException("Question not found.");

    public async Task<Metric> GetMetricsAsync(int questionId, CancellationToken cancellationToken = default)
    {
        var question = await ActiveQuestions().Include(question => question.Metric)
            .SingleOrDefaultAsync(question => question.Id == questionId, cancellationToken)
            ?? throw new NotFoundException("Question not found.");
        return question.Metric;
    }

    public async Task<Question> UpdateAsync(Viewer viewer, int questionId, QuestionRequest request, CancellationToken cancellationToken = default)
    {
        var question = await GetAsync(questionId, cancellationToken);
        EnsureCanModify(viewer, question);

        Apply(question, request);
        await db.SaveChangesAsync(cancellationToken);
        return question;
    }

    public async Task DeleteAsync(Viewer viewer, int questionId, CancellationToken cancellationToken = default)
    {
        var question = await GetAsync(questionId, cancellationToken);
        EnsureCanModify(viewer, question);

        question.DeletedWhen = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task<Question> LinkVideoAsync(Viewer viewer, int questionId, int? videoId, CancellationToken cancellationToken = default)
    {
        var question = await GetAsync(questionId, cancellationToken);
        EnsureCanModify(viewer, question);

        question.VideoSolution = videoId is null
            ? null
            : await db.Videos.Where(VideoVisibility.VisibleTo(viewer)).SingleOrDefaultAsync(video => video.Id == videoId, cancellationToken)
                ?? throw new NotFoundException("Video not found.");
        await db.SaveChangesAsync(cancellationToken);
        return question;
    }

    public Task<ReactionResponse> LikeAsync(int callerId, int questionId, CancellationToken cancellationToken = default) =>
        ReactAsync(callerId, questionId, question => (question.Likes, question.Dislikes), cancellationToken);

    public Task<ReactionResponse> DislikeAsync(int callerId, int questionId, CancellationToken cancellationToken = default) =>
        ReactAsync(callerId, questionId, question => (question.Dislikes, question.Likes), cancellationToken);

    public async Task<AttemptResponse> RecordAttemptAsync(int callerId, int questionId, Verdict verdict, CancellationToken cancellationToken = default)
    {
        var caller = await db.Users
            .Include(user => user.Metrics)
            .Include(user => user.Team).ThenInclude(team => team!.Metrics)
            .Include(user => user.QuestionSolved.Where(solvedQuestion => solvedQuestion.Id == questionId))
            .Include(user => user.QuestionTried.Where(tried => tried.Question.Id == questionId)).ThenInclude(tried => tried.Question)
            .SingleOrDefaultAsync(user => user.Id == callerId, cancellationToken)
            ?? throw new ForbiddenException("Only users can attempt questions.");
        var question = await ActiveQuestions().Include(question => question.Metric)
            .SingleOrDefaultAsync(question => question.Id == questionId, cancellationToken)
            ?? throw new NotFoundException("Question not found.");

        caller.Metrics.Record(verdict);
        question.Metric.Record(verdict);
        if (caller.Team is { DeletedWhen: null } team)
            team.Metrics.Record(verdict);

        var solved = caller.QuestionSolved.Any(solvedQuestion => solvedQuestion.Id == questionId);
        var triedRow = caller.QuestionTried.SingleOrDefault(tried => tried.Question.Id == questionId);
        if (verdict == Verdict.Accepted)
        {
            if (!solved)
                caller.QuestionSolved.Add(question);
            if (triedRow is not null)
            {
                caller.QuestionTried.Remove(triedRow);
                db.Remove(triedRow);
            }
        }
        else if (!solved)
        {
            if (triedRow is null)
                caller.QuestionTried.Add(new QuestionTried { User = caller, Question = question, LastVerdict = verdict });
            else
                triedRow.LastVerdict = verdict;
        }

        await db.SaveChangesAsync(cancellationToken);
        return new AttemptResponse(
            caller.QuestionSolved.Any(solvedQuestion => solvedQuestion.Id == questionId),
            caller.QuestionTried.Any(tried => tried.Question.Id == questionId));
    }

    private async Task<ReactionResponse> ReactAsync(
        int callerId,
        int questionId,
        Func<Question, (List<User> Chosen, List<User> Opposite)> select,
        CancellationToken cancellationToken)
    {
        var caller = await db.Users.SingleOrDefaultAsync(user => user.Id == callerId, cancellationToken)
            ?? throw new ForbiddenException("Only users can react to questions.");
        var question = await GetAsync(questionId, cancellationToken);

        var (chosen, opposite) = select(question);
        Reactions.Toggle(chosen, opposite, caller);
        await db.SaveChangesAsync(cancellationToken);
        return Reactions.StateFor(question.Likes, question.Dislikes, callerId);
    }

    private IQueryable<Question> ActiveQuestions() =>
        db.Questions
            .Include(question => question.Author)
            .Include(question => question.VideoSolution)
            .Include(question => question.Likes)
            .Include(question => question.Dislikes)
            .Where(question => question.DeletedWhen == null)
            .AsSplitQuery();

    private static void EnsureCanModify(Viewer viewer, Question question)
    {
        var isAuthor = viewer.AccountId is not null && question.Author?.Id == viewer.AccountId;
        if (!viewer.IsAdmin && !isAuthor)
            throw new ForbiddenException("Only the author or an admin can modify this question.");
    }

    private void Apply(Question question, QuestionRequest request)
    {
        var title = request.Title?.Trim();
        if (string.IsNullOrEmpty(title))
            throw new InvalidInputException("The question title cannot be blank.");
        if (title.Length > limits.Value.TitleMaxLength)
            throw new InvalidInputException($"The question title cannot exceed {limits.Value.TitleMaxLength} characters.");

        var path = request.QuestionPath?.Trim();
        if (string.IsNullOrEmpty(path))
            throw new InvalidInputException("The question path cannot be blank.");

        EnsurePathLength(path, "question");
        ValidatePath(path, request.IsExternal, "question");
        var solutionPath = string.IsNullOrWhiteSpace(request.SolutionPath) ? null : request.SolutionPath.Trim();
        if (solutionPath is not null)
        {
            EnsurePathLength(solutionPath, "solution");
            ValidatePath(solutionPath, request.IsExternal, "solution");
        }

        question.Title = title;
        question.IsExternal = request.IsExternal;
        question.QuestionPath = path;
        question.SolutionPath = solutionPath;
    }

    private void EnsurePathLength(string path, string name)
    {
        if (path.Length > limits.Value.PathMaxLength)
            throw new InvalidInputException($"The {name} path cannot exceed {limits.Value.PathMaxLength} characters.");
    }

    private static void ValidatePath(string path, bool isExternal, string name)
    {
        if (isExternal)
        {
            if (!IsHttpUrl(path))
                throw new InvalidInputException($"An external {name} path must be an absolute http or https URL.");
            return;
        }

        if (UriSchemePrefix().IsMatch(path))
            throw new InvalidInputException($"An internal {name} path cannot be an absolute URI.");
        if (path.Split('/', '\\').Contains(".."))
            throw new InvalidInputException($"An internal {name} path cannot contain '..' segments.");
    }

    private static bool IsHttpUrl(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    [GeneratedRegex("^[a-zA-Z][a-zA-Z0-9+.-]*:")]
    private static partial Regex UriSchemePrefix();
}
