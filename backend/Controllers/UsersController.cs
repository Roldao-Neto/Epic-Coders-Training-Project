using backend.Authorization;
using backend.Contracts;
using backend.Extensions;
using backend.Services;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/users")]
public class UsersController(UserProfileService profiles, UserModerationService moderation) : ControllerBase
{
    [HttpGet("me")]
    public async Task<ActionResult<UserProfileResponse>> GetMe(CancellationToken cancellationToken) =>
        UserProfileResponse.From(await profiles.GetAsync(User.GetAccountId(), cancellationToken));

    [HttpGet("video-bans")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<IReadOnlyList<VideoBannedUserResponse>> ListVideoBanned(CancellationToken cancellationToken) =>
        [.. (await moderation.ListVideoBannedAsync(cancellationToken)).Select(VideoBannedUserResponse.From)];

    [HttpGet("{id:int}")]
    public async Task<ActionResult<UserProfileResponse>> Get(int id, CancellationToken cancellationToken) =>
        UserProfileResponse.From(await profiles.GetAsync(id, cancellationToken));

    [HttpPut("{id:int}/video-ban")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<IActionResult> BanFromVideos(int id, CancellationToken cancellationToken)
    {
        await moderation.BanFromVideosAsync(id, cancellationToken);
        return NoContent();
    }

    [HttpDelete("{id:int}/video-ban")]
    [Authorize(Policy = AuthorizationExtensions.AdminPolicy)]
    public async Task<IActionResult> UnbanFromVideos(int id, CancellationToken cancellationToken)
    {
        await moderation.UnbanFromVideosAsync(id, cancellationToken);
        return NoContent();
    }
}
