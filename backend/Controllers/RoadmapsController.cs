using backend.Authorization;
using backend.Contracts;
using backend.Extensions;
using backend.Services;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/roadmaps")]
public class RoadmapsController(RoadmapService roadmaps) : ControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    public async Task<IReadOnlyList<RoadmapResponse>> List(CancellationToken cancellationToken)
    {
        var viewer = User.GetViewer();
        return [.. (await roadmaps.ListAsync(viewer, cancellationToken)).Select(roadmap => RoadmapResponse.From(roadmap, viewer))];
    }

    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<ActionResult<RoadmapResponse>> Get(int id, CancellationToken cancellationToken)
    {
        var viewer = User.GetViewer();
        return RoadmapResponse.From(await roadmaps.GetAsync(id, viewer, cancellationToken), viewer);
    }

    [HttpPost]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<ActionResult<RoadmapResponse>> Create(RoadmapRequest request, CancellationToken cancellationToken)
    {
        var roadmap = await roadmaps.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = roadmap.Id }, RoadmapResponse.From(roadmap, User.GetViewer()));
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<ActionResult<RoadmapResponse>> Update(int id, RoadmapRequest request, CancellationToken cancellationToken) =>
        RoadmapResponse.From(await roadmaps.UpdateAsync(id, request, cancellationToken), User.GetViewer());

    [HttpDelete("{id:int}")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        await roadmaps.DeleteAsync(id, cancellationToken);
        return NoContent();
    }
}
