using backend.Configuration;
using backend.Services;

namespace backend.Extensions;

public static class AdminAccountsExtensions
{
    private const int MaxEmailLength = 254;

    public static IServiceCollection AddAdminAccounts(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<AdminOptions>()
            .Bind(configuration.GetSection(AdminOptions.SectionName))
            .Validate(
                options => options.ListedEmails.All(IsPlausibleEmail),
                "Admin:Emails must be a comma-separated list of email addresses.")
            .ValidateOnStart();

        services.AddScoped<IAccountTypeConverter, PostgresAccountTypeConverter>();

        return services;
    }

    private static bool IsPlausibleEmail(string email)
    {
        var at = email.IndexOf('@');
        return email.Length <= MaxEmailLength
            && at > 0
            && at < email.Length - 1
            && at == email.LastIndexOf('@');
    }
}
