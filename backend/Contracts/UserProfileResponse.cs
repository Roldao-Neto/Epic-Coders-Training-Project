using backend.Models;

namespace backend.Contracts;

public sealed record QuestionSummaryResponse(int Id, string Title);

public sealed record UserProfileResponse(
    int Id,
    string Username,
    DateTime CreationDate,
    int? TeamId,
    bool IsBannedFromVideos,
    MetricResponse Metrics,
    IReadOnlyList<QuestionSummaryResponse> Solved,
    IReadOnlyList<QuestionSummaryResponse> Tried)
{
    public static UserProfileResponse From(User user) => new(
        user.Id,
        user.Username,
        user.CreationDate,
        user.Team is { DeletedWhen: null } team ? team.Id : null,
        user.VideoBannedWhen is not null,
        MetricResponse.From(user.Metrics),
        Summaries(user.QuestionSolved),
        Summaries(user.QuestionTried));

    private static List<QuestionSummaryResponse> Summaries(IEnumerable<Question> questions) =>
        [.. questions
            .Where(question => question.DeletedWhen is null)
            .OrderBy(question => question.Id)
            .Select(question => new QuestionSummaryResponse(question.Id, question.Title))];
}
