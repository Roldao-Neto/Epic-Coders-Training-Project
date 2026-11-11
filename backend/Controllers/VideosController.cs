using backend.Authorization;
using backend.Contracts;
using backend.Extensions;
using backend.Services;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/videos")]
public class VideosController(VideoService videos) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<VideoResponse>> List(CancellationToken cancellationToken) =>
        [.. (await videos.ListAsync(User.GetViewer(), cancellationToken)).Select(VideoResponse.From)];

    [HttpGet("pending")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<IReadOnlyList<VideoResponse>> ListPending(CancellationToken cancellationToken) =>
        [.. (await videos.ListPendingAsync(cancellationToken)).Select(VideoResponse.From)];

    [HttpPost("{id:int}/approve")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<ActionResult<VideoResponse>> Approve(int id, CancellationToken cancellationToken) =>
        VideoResponse.From(await videos.ApproveAsync(id, cancellationToken));

    [HttpPost("{id:int}/reject")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<ActionResult<VideoResponse>> Reject(int id, VideoRejectRequest request, CancellationToken cancellationToken) =>
        VideoResponse.From(await videos.RejectAsync(id, request, cancellationToken));

    [HttpPut("{id:int}/placement")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<ActionResult<VideoResponse>> Place(int id, VideoPlacementRequest request, CancellationToken cancellationToken) =>
        VideoResponse.From(await videos.PlaceAsync(id, request, cancellationToken));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<VideoResponse>> Get(int id, CancellationToken cancellationToken) =>
        VideoResponse.From(await videos.GetAsync(User.GetViewer(), id, cancellationToken));

    [HttpGet("{id:int}/questions")]
    public async Task<IReadOnlyList<QuestionResponse>> ListQuestions(int id, CancellationToken cancellationToken) =>
        [.. (await videos.ListQuestionsAsync(User.GetViewer(), id, cancellationToken)).Select(QuestionResponse.From)];

    [HttpPost("{id:int}/like")]
    public async Task<ActionResult<ReactionResponse>> Like(int id, CancellationToken cancellationToken) =>
        await videos.LikeAsync(User.GetViewer(), id, cancellationToken);

    [HttpPost("{id:int}/dislike")]
    public async Task<ActionResult<ReactionResponse>> Dislike(int id, CancellationToken cancellationToken) =>
        await videos.DislikeAsync(User.GetViewer(), id, cancellationToken);

    [HttpPost]
    public async Task<ActionResult<VideoResponse>> Create(VideoCreateRequest request, CancellationToken cancellationToken)
    {
        var video = await videos.CreateAsync(User.GetAccountId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = video.Id }, VideoResponse.From(video));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<VideoResponse>> Update(int id, VideoRequest request, CancellationToken cancellationToken) =>
        VideoResponse.From(await videos.UpdateAsync(User.GetViewer(), id, request, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await videos.DeleteAsync(User.GetViewer(), id, cancellationToken);
        return NoContent();
    }
}
