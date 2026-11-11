using System.Net;
using System.Net.Http.Json;

using backend.Configuration;
using backend.Contracts;
using backend.Data;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace EpicCoders.Tests.Controllers;

public class QuestionsEndpointsTests
{
    private static readonly QuestionRequest ValidRequest = new("Two Sum", false, "questions/two-sum.md", null);

    [Theory]
    [InlineData("GET", "/api/questions")]
    [InlineData("GET", "/api/questions/1")]
    [InlineData("GET", "/api/questions/1/metrics")]
    [InlineData("POST", "/api/questions")]
    [InlineData("PUT", "/api/questions/1")]
    [InlineData("DELETE", "/api/questions/1")]
    [InlineData("POST", "/api/questions/1/like")]
    [InlineData("POST", "/api/questions/1/dislike")]
    [InlineData("POST", "/api/questions/1/attempts")]
    [InlineData("PUT", "/api/questions/1/video")]
    public async Task AnyRoute_WithoutSession_ReturnsUnauthorized(string method, string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), route));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Create_ForUser_ReturnsCreatedWithAuthor()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PostAsJsonAsync("/api/questions", ValidRequest);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var question = (await response.Content.ReadFromJsonAsync<QuestionResponse>())!;
        Assert.NotNull(question.AuthorId);
        Assert.Equal("octocat", question.AuthorUsername);
        Assert.Equal("octocat", (await client.GetFromJsonAsync<QuestionResponse>($"/api/questions/{question.Id}"))!.AuthorUsername);
        Assert.Equal("octocat", Assert.Single((await client.GetFromJsonAsync<List<QuestionResponse>>("/api/questions"))!).AuthorUsername);
    }

    [Fact]
    public async Task Create_ForAdmin_ReturnsCreatedWithAuthor()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/questions", ValidRequest);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var question = (await response.Content.ReadFromJsonAsync<QuestionResponse>())!;
        Assert.NotNull(question.AuthorId);
        Assert.Equal("octocat", question.AuthorUsername);
    }

    [Fact]
    public async Task Reads_ForUser_CarryAuthorUsernameOfAdminAuthor()
    {
        using var factory = AuthTestFactory.Create();
        int questionId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var admin = await TestAccounts.AddAdminAsync(db, "root");
            questionId = (await TestContent.AddQuestionAsync(db, author: admin)).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal("root", (await client.GetFromJsonAsync<QuestionResponse>($"/api/questions/{questionId}"))!.AuthorUsername);
        Assert.Equal("root", Assert.Single((await client.GetFromJsonAsync<List<QuestionResponse>>("/api/questions"))!).AuthorUsername);
    }

    [Fact]
    public async Task UpdateAndDelete_ForAdmin_OfUsersQuestion_Succeed()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory, authorUsername: "someone");
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/questions/{questionId}", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/questions/{questionId}")).StatusCode);
    }

    [Fact]
    public async Task UpdateAndDelete_ForUser_OfOthersQuestion_ReturnForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory, authorUsername: "someone");
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"/api/questions/{questionId}", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/questions/{questionId}")).StatusCode);
    }

    [Fact]
    public async Task Reads_ForUser_ReturnOk()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var list = await client.GetFromJsonAsync<List<QuestionResponse>>("/api/questions");
        var question = await client.GetFromJsonAsync<QuestionResponse>($"/api/questions/{questionId}");

        Assert.Equal(questionId, Assert.Single(list!).Id);
        Assert.Equal(questionId, question!.Id);
    }

    [Fact]
    public async Task CreateGetUpdateDelete_ForAdmin_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var create = await client.PostAsJsonAsync("/api/questions", ValidRequest);

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var question = (await create.Content.ReadFromJsonAsync<QuestionResponse>())!;
        Assert.Equal($"/api/questions/{question.Id}", create.Headers.Location!.AbsolutePath);

        var update = await client.PutAsJsonAsync($"/api/questions/{question.Id}",
            new QuestionRequest("Three Sum", true, "https://example.com/three-sum", "https://example.com/three-sum/solution"));
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var updated = (await update.Content.ReadFromJsonAsync<QuestionResponse>())!;
        Assert.Equal("Three Sum", updated.Title);
        Assert.True(updated.IsExternal);

        var delete = await client.DeleteAsync($"/api/questions/{question.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/questions/{question.Id}")).StatusCode);
    }

    [Theory]
    [InlineData("", false, "questions/a.md")]
    [InlineData("   ", false, "questions/a.md")]
    [InlineData("Title", true, "not-a-url")]
    [InlineData("Title", false, "https://example.com/a")]
    public async Task Create_WithInvalidBody_ReturnsBadRequest(string title, bool isExternal, string path)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/questions", new QuestionRequest(title, isExternal, path, null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(true, "https://example.com/a", "javascript:alert(1)")]
    [InlineData(true, "https://example.com/a", "not-a-url")]
    [InlineData(false, "questions/a.md", "https://example.com/s")]
    [InlineData(false, "questions/a.md", "../secrets.md")]
    [InlineData(false, "../a.md", null)]
    public async Task Create_WithInvalidPaths_ReturnsBadRequest(bool isExternal, string path, string? solutionPath)
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/questions", new QuestionRequest("Title", isExternal, path, solutionPath));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTooLongTitle_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/questions",
            ValidRequest with { Title = new string('a', 201) });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTitleOverConfiguredLimit_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create(services =>
            services.Configure<QuestionLimitsOptions>(options => options.TitleMaxLength = 10));
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync("/api/questions", ValidRequest with { Title = new string('a', 11) });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task UpdateAndDelete_OfUnknownOrDeletedQuestion_ReturnNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var deletedId = await SeedQuestionAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/questions/999", ValidRequest)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync("/api/questions/999")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/questions/{deletedId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/questions/{deletedId}", ValidRequest)).StatusCode);
    }

    [Fact]
    public async Task List_ExcludesDeletedQuestions()
    {
        using var factory = AuthTestFactory.Create();
        var activeId = await SeedQuestionAsync(factory);
        await SeedQuestionAsync(factory, deleted: true);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var list = await client.GetFromJsonAsync<List<QuestionResponse>>("/api/questions");

        Assert.Equal(activeId, Assert.Single(list!).Id);
    }

    [Fact]
    public async Task List_WithKindAndAuthorId_FiltersAndRejectsUnknownKind()
    {
        using var factory = AuthTestFactory.Create();
        int authorId, externalId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var author = await TestAccounts.AddUserAsync(db, "someone");
            await TestContent.AddQuestionAsync(db, "Internal");
            externalId = (await TestContent.AddQuestionAsync(db, "External", author: author, isExternal: true)).Id;
            authorId = author.Id;
        }
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var recommended = await client.GetFromJsonAsync<List<QuestionResponse>>("/api/questions?kind=recommended");
        var byAuthor = await client.GetFromJsonAsync<List<QuestionResponse>>($"/api/questions?authorId={authorId}");

        Assert.Equal(externalId, Assert.Single(recommended!).Id);
        Assert.Equal(externalId, Assert.Single(byAuthor!).Id);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/questions?kind=bogus")).StatusCode);
    }

    [Fact]
    public async Task LikeAndDislike_ForUser_ReturnReactionState()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var like = await client.PostAsync($"/api/questions/{questionId}/like", null);
        Assert.Equal(HttpStatusCode.OK, like.StatusCode);
        Assert.Equal(new ReactionResponse(1, 0, true, false), await like.Content.ReadFromJsonAsync<ReactionResponse>());

        var dislike = await client.PostAsync($"/api/questions/{questionId}/dislike", null);
        Assert.Equal(new ReactionResponse(0, 1, false, true), await dislike.Content.ReadFromJsonAsync<ReactionResponse>());

        var question = await client.GetFromJsonAsync<QuestionResponse>($"/api/questions/{questionId}");
        Assert.Equal(0, question!.Likes);
        Assert.Equal(1, question.Dislikes);
    }

    [Fact]
    public async Task Like_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsync($"/api/questions/{questionId}/like", null)).StatusCode);
    }

    [Fact]
    public async Task Attempt_ForUser_ReturnsSolvedAndTried()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var wrong = await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new { verdict = "WrongAnswer" });
        Assert.Equal(HttpStatusCode.OK, wrong.StatusCode);
        Assert.Equal(new AttemptResponse(false, true), await wrong.Content.ReadFromJsonAsync<AttemptResponse>());

        var accepted = await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new { verdict = "Accepted" });
        Assert.Equal(new AttemptResponse(true, false), await accepted.Content.ReadFromJsonAsync<AttemptResponse>());
    }

    [Fact]
    public async Task Metrics_ReflectsAttempts_AndDeletedQuestionIsNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new { verdict = "Accepted" });

        var metrics = await client.GetFromJsonAsync<MetricResponse>($"/api/questions/{questionId}/metrics");
        Assert.Equal(1, metrics!.Attempts);
        Assert.Equal(1, metrics.Accepted);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Questions.FindAsync(questionId))!.DeletedWhen = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        var afterDelete = await client.GetAsync($"/api/questions/{questionId}/metrics");
        Assert.Equal(HttpStatusCode.NotFound, afterDelete.StatusCode);
    }

    [Theory]
    [InlineData("{\"verdict\":\"Nope\"}")]
    [InlineData("{\"verdict\":99}")]
    [InlineData("{\"verdict\":1}")]
    [InlineData("{}")]
    public async Task Attempt_WithInvalidBody_ReturnsBadRequest(string body)
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PostAsync(
            $"/api/questions/{questionId}/attempts",
            new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Attempt_ForAdmin_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var response = await client.PostAsJsonAsync($"/api/questions/{questionId}/attempts", new { verdict = "Accepted" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task LinkVideo_ForAdmin_LinksAndUnlinks()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        var videoId = await SeedVideoAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var link = await client.PutAsJsonAsync($"/api/questions/{questionId}/video", new QuestionVideoRequest(videoId));
        Assert.Equal(HttpStatusCode.OK, link.StatusCode);
        Assert.Equal(videoId, (await link.Content.ReadFromJsonAsync<QuestionResponse>())!.VideoSolutionId);

        var unlink = await client.PutAsJsonAsync($"/api/questions/{questionId}/video", new QuestionVideoRequest(null));
        Assert.Null((await unlink.Content.ReadFromJsonAsync<QuestionResponse>())!.VideoSolutionId);
    }

    [Fact]
    public async Task LinkVideo_ForUser_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PutAsJsonAsync($"/api/questions/{questionId}/video", new QuestionVideoRequest(videoId));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task LinkVideo_WithUnknownVideoOrInvalidId_ReturnsNotFoundOrBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        var questionId = await SeedQuestionAsync(factory);
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        Assert.Equal(HttpStatusCode.NotFound,
            (await client.PutAsJsonAsync($"/api/questions/{questionId}/video", new QuestionVideoRequest(999))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PutAsJsonAsync($"/api/questions/{questionId}/video", new QuestionVideoRequest(0))).StatusCode);
    }

    private static async Task<int> SeedVideoAsync(WebApplicationFactory<Program> factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await TestContent.AddVideoAsync(db)).Id;
    }

    private static async Task<int> SeedQuestionAsync(WebApplicationFactory<Program> factory, bool deleted = false, string? authorUsername = null)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var author = authorUsername is null ? null : await TestAccounts.AddUserAsync(db, authorUsername);
        return (await TestContent.AddQuestionAsync(db, deleted: deleted, author: author)).Id;
    }
}
