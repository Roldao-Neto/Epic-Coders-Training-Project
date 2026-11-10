using backend.Authorization;
using backend.Contracts;
using backend.Services;

using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/study-groups")]
public class StudyGroupsController(StudyGroupService studyGroups) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<StudyGroupResponse>> Create(StudyGroupNameRequest request, CancellationToken cancellationToken)
    {
        var group = await studyGroups.CreateAsync(User.GetAccountId(), request.Name, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = group.Id }, StudyGroupResponse.From(group));
    }

    [HttpGet]
    public async Task<IReadOnlyList<StudyGroupResponse>> List(CancellationToken cancellationToken) =>
        [.. (await studyGroups.ListAsync(cancellationToken)).Select(StudyGroupResponse.From)];

    [HttpGet("{id:int}")]
    public async Task<ActionResult<StudyGroupResponse>> Get(int id, CancellationToken cancellationToken) =>
        StudyGroupResponse.From(await studyGroups.GetAsync(id, cancellationToken));

    [HttpPut("{id:int}")]
    public async Task<ActionResult<StudyGroupResponse>> Rename(int id, StudyGroupNameRequest request, CancellationToken cancellationToken) =>
        StudyGroupResponse.From(await studyGroups.RenameAsync(User.GetAccountId(), id, request.Name, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Disband(int id, CancellationToken cancellationToken)
    {
        await studyGroups.DisbandAsync(User.GetAccountId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:int}/members")]
    public async Task<ActionResult<StudyGroupResponse>> Join(int id, CancellationToken cancellationToken) =>
        StudyGroupResponse.From(await studyGroups.JoinAsync(User.GetAccountId(), id, cancellationToken));

    [HttpDelete("{id:int}/members/me")]
    public async Task<IActionResult> Leave(int id, CancellationToken cancellationToken)
    {
        await studyGroups.LeaveAsync(User.GetAccountId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPut("{id:int}/manager")]
    public async Task<ActionResult<StudyGroupResponse>> TransferManager(int id, ManagerTransferRequest request, CancellationToken cancellationToken) =>
        StudyGroupResponse.From(await studyGroups.TransferManagerAsync(User.GetAccountId(), id, request.UserId, cancellationToken));
}
