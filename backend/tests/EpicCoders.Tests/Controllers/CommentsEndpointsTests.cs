using System.Net;
using System.Net.Http.Json;

using backend.Contracts;
using backend.Data;
using backend.Models;

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

using static EpicCoders.Tests.TestAccounts;
using static EpicCoders.Tests.TestContent;

namespace EpicCoders.Tests.Controllers;

public class CommentsEndpointsTests
{
    [Theory]
    [InlineData("GET", "/api/videos/1/comments")]
    [InlineData("POST", "/api/videos/1/comments")]
    [InlineData("GET", "/api/comments/1")]
    [InlineData("DELETE", "/api/comments/1")]
    [InlineData("POST", "/api/comments/1/replies")]
    public async Task AnyRoute_WithoutSession_ReturnsUnauthorized(string method, string route)
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), route));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task CreateListGetDelete_RoundTrip()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var create = await client.PostAsJsonAsync($"/api/videos/{videoId}/comments", new CommentTextRequest("  nice video  "));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var comment = (await create.Content.ReadFromJsonAsync<CommentResponse>())!;
        Assert.Equal($"/api/comments/{comment.Id}", create.Headers.Location!.AbsolutePath);
        Assert.Equal("nice video", comment.Text);
        Assert.Equal("octocat", comment.AuthorUsername);

        var thread = await client.GetFromJsonAsync<List<CommentResponse>>($"/api/videos/{videoId}/comments");
        Assert.Equal(comment.Id, Assert.Single(thread!).Id);
        Assert.Equal(comment.Id, (await client.GetFromJsonAsync<CommentResponse>($"/api/comments/{comment.Id}"))!.Id);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/comments/{comment.Id}")).StatusCode);

        var removed = Assert.Single((await client.GetFromJsonAsync<List<CommentResponse>>($"/api/videos/{videoId}/comments"))!);
        Assert.True(removed.IsDeleted);
        Assert.Equal(CommentResponse.RemovedText, removed.Text);
        Assert.Equal(HttpStatusCode.Conflict, (await client.DeleteAsync($"/api/comments/{comment.Id}")).StatusCode);
    }

    [Fact]
    public async Task Reply_CreatesNestedCommentAndRejectsDeletedParent()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);
        var top = (await (await client.PostAsJsonAsync($"/api/videos/{videoId}/comments", new CommentTextRequest("top"))).Content.ReadFromJsonAsync<CommentResponse>())!;

        var create = await client.PostAsJsonAsync($"/api/comments/{top.Id}/replies", new CommentTextRequest("reply"));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var reply = (await create.Content.ReadFromJsonAsync<CommentResponse>())!;
        Assert.Equal($"/api/comments/{reply.Id}", create.Headers.Location!.AbsolutePath);
        var thread = await client.GetFromJsonAsync<List<CommentResponse>>($"/api/videos/{videoId}/comments");
        Assert.Equal(reply.Id, Assert.Single(Assert.Single(thread!).Replies).Id);

        await client.DeleteAsync($"/api/comments/{top.Id}");
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync($"/api/comments/{top.Id}/replies", new CommentTextRequest("late"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync($"/api/comments/{reply.Id}/replies", new CommentTextRequest(" "))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/comments/999/replies", new CommentTextRequest("hi"))).StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Create_WithBlankText_ReturnsBadRequest(string text)
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PostAsJsonAsync($"/api/videos/{videoId}/comments", new CommentTextRequest(text));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithTooLongText_ReturnsBadRequest()
    {
        using var factory = AuthTestFactory.Create();
        var videoId = await SeedVideoAsync(factory);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var response = await client.PostAsJsonAsync($"/api/videos/{videoId}/comments", new CommentTextRequest(new string('a', 2001)));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Delete_OtherAuthorsComment_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        int commentId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var alice = await AddUserAsync(db, "alice");
            var video = await AddVideoAsync(db);
            commentId = (await new backend.Services.CommentService(db).CreateAsync(ViewerOf(alice), video.Id, "mine")).Id;
        }
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/comments/{commentId}")).StatusCode);
    }

    [Fact]
    public async Task Routes_ForUnknownOrDeletedVideo_ReturnNotFound()
    {
        using var factory = AuthTestFactory.Create();
        var deletedVideoId = await SeedVideoAsync(factory, deleted: true);
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{deletedVideoId}/comments")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync($"/api/videos/{deletedVideoId}/comments", new CommentTextRequest("hi"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/comments/999")).StatusCode);
    }

    [Fact]
    public async Task Admin_CanCommentAndDeleteOthersComment()
    {
        using var factory = AuthTestFactory.Create();
        int videoId;
        int commentId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var alice = await AddUserAsync(db, "alice");
            var video = await AddVideoAsync(db);
            videoId = video.Id;
            commentId = (await new backend.Services.CommentService(db).CreateAsync(ViewerOf(alice), video.Id, "mine")).Id;
        }
        using var client = await AuthTestFactory.CreateAdminClientAsync(factory);

        var create = await client.PostAsJsonAsync($"/api/videos/{videoId}/comments", new CommentTextRequest("hi"));

        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        Assert.Equal("octocat", (await create.Content.ReadFromJsonAsync<CommentResponse>())!.AuthorUsername);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/comments/{commentId}")).StatusCode);
    }

    private static async Task<int> SeedVideoAsync(WebApplicationFactory<Program> factory, bool deleted = false)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await AddVideoAsync(db, deleted: deleted)).Id;
    }
}
