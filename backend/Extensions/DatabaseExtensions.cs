using backend.Configuration;
using backend.Data;

using Microsoft.EntityFrameworkCore;

namespace backend.Extensions;

public static class DatabaseExtensions
{
    public const string HealthPath = "/health";

    public static IServiceCollection AddDatabaseHealthCheck(this IServiceCollection services)
    {
        services.AddHealthChecks().AddDbContextCheck<AppDbContext>();
        return services;
    }

    public static WebApplication MapDatabaseHealthCheck(this WebApplication app)
    {
        app.MapHealthChecks(HealthPath).AllowAnonymous();
        return app;
    }

    public static WebApplication MigrateDatabaseIfConfigured(this WebApplication app)
    {
        var options = app.Configuration.GetSection(DatabaseOptions.SectionName).Get<DatabaseOptions>();
        if (options?.MigrateOnStartup != true)
        {
            return app;
        }

        app.Logger.LogInformation("Applying pending migrations");
        using var scope = app.Services.CreateScope();
        scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
        return app;
    }
}
