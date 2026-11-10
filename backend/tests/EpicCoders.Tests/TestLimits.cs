using backend.Configuration;

using Microsoft.Extensions.Options;

namespace EpicCoders.Tests;

internal static class TestLimits
{
    public static IOptions<QuestionLimitsOptions> Default => Options.Create(new QuestionLimitsOptions());

    public static IOptions<QuestionLimitsOptions> Question(int titleMaxLength, int pathMaxLength) =>
        Options.Create(new QuestionLimitsOptions { TitleMaxLength = titleMaxLength, PathMaxLength = pathMaxLength });
}
