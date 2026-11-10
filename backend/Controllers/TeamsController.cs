using backend.Authorization;
using backend.Contracts;
using backend.Services;

using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/teams")]
public class TeamsController(TeamService teams) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<TeamResponse>> Create(TeamNameRequest request, CancellationToken cancellationToken)
    {
        var team = await teams.CreateAsync(User.GetAccountId(), request.Name, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = team.Id }, TeamResponse.From(team));
    }

    [HttpGet]
    public async Task<IReadOnlyList<TeamResponse>> List(CancellationToken cancellationToken) =>
        [.. (await teams.ListAsync(cancellationToken)).Select(TeamResponse.From)];

    [HttpGet("{id:int}")]
    public async Task<ActionResult<TeamResponse>> Get(int id, CancellationToken cancellationToken) =>
        TeamResponse.From(await teams.GetAsync(id, cancellationToken));

    [HttpGet("{id:int}/metrics")]
    public async Task<ActionResult<MetricResponse>> Metrics(int id, CancellationToken cancellationToken) =>
        MetricResponse.From(await teams.GetMetricsAsync(id, cancellationToken));

    [HttpPut("{id:int}")]
    public async Task<ActionResult<TeamResponse>> Rename(int id, TeamNameRequest request, CancellationToken cancellationToken) =>
        TeamResponse.From(await teams.RenameAsync(User.GetAccountId(), id, request.Name, cancellationToken));

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Disband(int id, CancellationToken cancellationToken)
    {
        await teams.DisbandAsync(User.GetAccountId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPut("{id:int}/manager")]
    public async Task<ActionResult<TeamResponse>> TransferManager(int id, ManagerTransferRequest request, CancellationToken cancellationToken) =>
        TeamResponse.From(await teams.TransferManagerAsync(User.GetAccountId(), id, request.UserId, cancellationToken));

    [HttpPost("{id:int}/members")]
    public async Task<ActionResult<TeamResponse>> Join(int id, CancellationToken cancellationToken) =>
        TeamResponse.From(await teams.JoinAsync(User.GetAccountId(), id, cancellationToken));

    [HttpDelete("{id:int}/members/me")]
    public async Task<IActionResult> Leave(int id, CancellationToken cancellationToken)
    {
        await teams.LeaveAsync(User.GetAccountId(), id, cancellationToken);
        return NoContent();
    }
}
