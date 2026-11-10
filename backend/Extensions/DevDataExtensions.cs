using backend.Configuration;
using backend.Data.Seeding;

namespace backend.Extensions;

public static class DevDataExtensions
{
    public static IServiceCollection AddDevDataSeeder(this IServiceCollection services)
    {
        services.AddScoped<DevDataSeeder>();
        return services;
    }

    public static async Task SeedDevDataIfConfiguredAsync(this WebApplication app)
    {
        var options = app.Configuration.GetSection(DatabaseOptions.SectionName).Get<DatabaseOptions>();
        if (options?.SeedOnStartup != true)
        {
            return;
        }

        if (!app.Environment.IsDevelopment())
        {
            throw new InvalidOperationException("Database:SeedOnStartup is allowed only in Development.");
        }

        using var scope = app.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<DevDataSeeder>().SeedAsync();
    }
}
