using backend.Configuration;

namespace backend.Extensions;

public static class ContentLimitsExtensions
{
    public static IServiceCollection AddQuestionLimits(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<QuestionLimitsOptions>()
            .Bind(configuration.GetSection(QuestionLimitsOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        return services;
    }
}
