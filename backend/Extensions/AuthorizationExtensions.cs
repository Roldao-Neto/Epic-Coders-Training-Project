using backend.Authorization;

using Microsoft.AspNetCore.Authorization;

namespace backend.Extensions;

public static class AuthorizationExtensions
{
    public const string AdminPolicy = "Admin";

    public static IServiceCollection AddAuthorizationPolicies(this IServiceCollection services)
    {
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(AdminPolicy, policy => policy.RequireRole(Roles.Admin));

        return services;
    }
}
