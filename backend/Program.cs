using backend.Controllers;
using backend.Data;
using backend.Extensions;
using backend.Services;

using Microsoft.EntityFrameworkCore;

AppContext.SetSwitch("Microsoft.AspNetCore.Authentication.SuppressAutoDefaultScheme", true);

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddApiDocumentation();
builder.Services.AddErrorHandling();
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddDatabaseHealthCheck();
builder.Services.AddDevDataSeeder();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<TeamService>();
builder.Services.AddScoped<StudyGroupService>();
builder.Services.AddScoped<QuestionService>();
builder.Services.AddScoped<VideoService>();
builder.Services.AddScoped<RoadmapService>();
builder.Services.AddScoped<CommentService>();
builder.Services.AddScoped<UserProfileService>();
builder.Services.AddScoped<UserModerationService>();
builder.Services.AddQuestionLimits(builder.Configuration);
builder.Services.AddAdminAccounts(builder.Configuration);
builder.Services.AddGitHubAuthentication(builder.Configuration);
builder.Services.AddSessionAuthentication();
builder.Services.AddAuthorizationPolicies();

var app = builder.Build();

app.MigrateDatabaseIfConfigured();
await app.SeedDevDataIfConfiguredAsync();

app.UseErrorHandling();
app.UseHttpsRedirection();
app.UseApiDocumentation();
app.UseAuthentication();
app.UseAuthorization();
app.MapDatabaseHealthCheck();
app.MapControllers();

app.Run();

// Entry point for WebApplicationFactory in the test project.
public partial class Program;
