using backend.Configuration;
using backend.Services;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Extensions;

public static class AuthenticationExtensions
{
    public static IServiceCollection AddGitHubAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<GitHubOptions>()
            .Bind(configuration.GetSection(GitHubOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddOptions<FrontendOptions>()
            .Bind(configuration.GetSection(FrontendOptions.SectionName))
            .Validate(IsValidFrontendUrl, "Frontend:Url must be an absolute http(s) URL without user info, query or fragment.")
            .ValidateOnStart();

        services.AddHttpClient<GitHubUserClient>(client =>
        {
            client.BaseAddress = new Uri("https://api.github.com/");
            client.DefaultRequestHeaders.UserAgent.ParseAdd("EpicCoders");
            client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        });

        services.AddSingleton<PostLoginRedirect>();
        services.AddScoped<GitHubOAuthEvents>();

        var github = configuration.GetSection(GitHubOptions.SectionName).Get<GitHubOptions>() ?? new GitHubOptions();

        services.AddAuthentication()
            .AddOAuth(GitHubOptions.Scheme, options =>
            {
                options.ClientId = github.ClientId;
                options.ClientSecret = github.ClientSecret;
                options.CallbackPath = github.CallbackPath;
                options.AuthorizationEndpoint = "https://github.com/login/oauth/authorize";
                options.TokenEndpoint = "https://github.com/login/oauth/access_token";
                options.Scope.Add("read:user");
                options.Scope.Add("user:email");
                options.EventsType = typeof(GitHubOAuthEvents);
            });

        return services;
    }

    private static bool IsValidFrontendUrl(FrontendOptions options)
    {
        if (!options.IsConfigured)
            return true;

        return Uri.TryCreate(options.Url, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
            && uri.UserInfo.Length == 0
            && uri.Query.Length == 0
            && uri.Fragment.Length == 0;
    }

    public static IServiceCollection AddSessionAuthentication(this IServiceCollection services)
    {
        services.AddSingleton<SessionTicketStore>();
        services.AddScoped<SessionValidator>();

        services.AddAuthentication(SessionOptions.Scheme)
            .AddCookie(SessionOptions.Scheme, options =>
            {
                options.Cookie.Name = SessionOptions.CookieName;
                options.ExpireTimeSpan = SessionOptions.SlidingExpiration;
                options.SlidingExpiration = true;

                options.Events = new CookieAuthenticationEvents
                {
                    OnValidatePrincipal = RejectInactiveAccountAsync,
                    OnRedirectToLogin = context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        return Task.CompletedTask;
                    },
                    OnRedirectToAccessDenied = context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        return Task.CompletedTask;
                    }
                };
            });

        services.AddOptions<CookieAuthenticationOptions>(SessionOptions.Scheme)
            .Configure<SessionTicketStore>((options, store) => options.SessionStore = store);

        return services;
    }

    private static async Task RejectInactiveAccountAsync(CookieValidatePrincipalContext context)
    {
        var validator = context.HttpContext.RequestServices.GetRequiredService<SessionValidator>();
        if (await validator.IsAccountActiveAsync(context.Principal!, context.HttpContext.RequestAborted))
            return;

        context.RejectPrincipal();
        await context.HttpContext.SignOutAsync(SessionOptions.Scheme);
    }
}
