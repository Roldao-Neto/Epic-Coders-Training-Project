using backend.Authorization;

namespace backend.Extensions;

public static class AuthorizationExtensions
{
    public const string AdminPolicy = "Admin";

    public static IServiceCollection AddAuthorizationPolicies(this IServiceCollection services)
    {
        services.AddAuthorizationBuilder()
            .AddPolicy(AdminPolicy, policy => policy.RequireRole(Roles.Admin));

        return services;
    }
}
