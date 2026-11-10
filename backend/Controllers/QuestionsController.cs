using backend.Authorization;
using backend.Contracts;
using backend.Services;

using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/questions")]
public class QuestionsController(QuestionService questions) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<QuestionResponse>> List([FromQuery] QuestionListKind? kind, [FromQuery] int? authorId, CancellationToken cancellationToken) =>
        [.. (await questions.ListAsync(kind, authorId, cancellationToken)).Select(QuestionResponse.From)];

    [HttpGet("{id:int}")]
    public async Task<ActionResult<QuestionResponse>> Get(int id, CancellationToken cancellationToken) =>
        QuestionResponse.From(await questions.GetAsync(id, cancellationToken));

    [HttpGet("{id:int}/metrics")]
    public async Task<ActionResult<MetricResponse>> Metrics(int id, CancellationToken cancellationToken) =>
        MetricResponse.From(await questions.GetMetricsAsync(id, cancellationToken));

    [HttpPost("{id:int}/like")]
    public async Task<ActionResult<ReactionResponse>> Like(int id, CancellationToken cancellationToken) =>
        await questions.LikeAsync(User.GetAccountId(), id, cancellationToken);

    [HttpPost("{id:int}/dislike")]
    public async Task<ActionResult<ReactionResponse>> Dislike(int id, CancellationToken cancellationToken) =>
        await questions.DislikeAsync(User.GetAccountId(), id, cancellationToken);

    [HttpPost("{id:int}/attempts")]
    public async Task<ActionResult<AttemptResponse>> Attempt(int id, AttemptRequest request, CancellationToken cancellationToken) =>
        await questions.RecordAttemptAsync(User.GetAccountId(), id, request.Verdict!.Value, cancellationToken);

    [HttpPost]
    public async Task<ActionResult<QuestionResponse>> Create(QuestionRequest request, CancellationToken cancellationToken)
    {
        var question = await questions.CreateAsync(User.GetAccountId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = question.Id }, QuestionResponse.From(question));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<QuestionResponse>> Update(int id, QuestionRequest request, CancellationToken cancellationToken) =>
        QuestionResponse.From(await questions.UpdateAsync(User.GetViewer(), id, request, cancellationToken));

    [HttpPut("{id:int}/video")]
    public async Task<ActionResult<QuestionResponse>> LinkVideo(int id, QuestionVideoRequest request, CancellationToken cancellationToken) =>
        QuestionResponse.From(await questions.LinkVideoAsync(User.GetViewer(), id, request.VideoId, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await questions.DeleteAsync(User.GetViewer(), id, cancellationToken);
        return NoContent();
    }
}
