using backend.Authorization;
using backend.Contracts;
using backend.Services;

using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
public class CommentsController(CommentService comments) : ControllerBase
{
    [HttpGet("api/videos/{videoId:int}/comments")]
    public async Task<IReadOnlyList<CommentResponse>> ListThread(int videoId, CancellationToken cancellationToken) =>
        await comments.ListThreadAsync(User.GetViewer(), videoId, cancellationToken);

    [HttpPost("api/videos/{videoId:int}/comments")]
    public async Task<ActionResult<CommentResponse>> Create(int videoId, CommentTextRequest request, CancellationToken cancellationToken)
    {
        var comment = await comments.CreateAsync(User.GetViewer(), videoId, request.Text, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = comment.Id }, CommentResponse.From(comment));
    }

    [HttpPost("api/comments/{id:int}/replies")]
    public async Task<ActionResult<CommentResponse>> Reply(int id, CommentTextRequest request, CancellationToken cancellationToken)
    {
        var reply = await comments.ReplyAsync(User.GetViewer(), id, request.Text, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = reply.Id }, CommentResponse.From(reply));
    }

    [HttpGet("api/comments/{id:int}")]
    public async Task<ActionResult<CommentResponse>> Get(int id, CancellationToken cancellationToken) =>
        CommentResponse.From(await comments.GetAsync(User.GetViewer(), id, cancellationToken));

    [HttpDelete("api/comments/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await comments.DeleteAsync(User.GetViewer(), id, cancellationToken);
        return NoContent();
    }
}
