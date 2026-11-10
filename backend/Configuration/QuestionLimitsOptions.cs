using System.ComponentModel.DataAnnotations;

namespace backend.Configuration;

public sealed class QuestionLimitsOptions
{
    public const string SectionName = "QuestionLimits";

    // Placeholder pending the BOCA values.
    [Range(1, int.MaxValue)]
    public int TitleMaxLength { get; set; } = 200;

    // Placeholder pending the BOCA values.
    [Range(1, int.MaxValue)]
    public int PathMaxLength { get; set; } = 2048;
}
