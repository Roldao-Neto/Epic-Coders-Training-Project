using System.Security.Claims;

using backend.Authorization;
using backend.Configuration;
using backend.Contracts;
using backend.Services;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("login")]
    public IActionResult Login([FromQuery] string? returnUrl, [FromServices] PostLoginRedirect redirect) =>
        Challenge(new AuthenticationProperties { RedirectUri = redirect.ForSuccess(returnUrl) }, GitHubOptions.Scheme);

    [HttpGet("me")]
    public ActionResult<MeResponse> Me() => new MeResponse(
        User.GetAccountId(),
        User.FindFirstValue(ClaimTypes.Name)!,
        User.FindFirstValue(ClaimTypes.Email)!,
        User.FindFirstValue(ClaimTypes.Role)!,
        User.FindFirstValue("urn:github:name"));

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(SessionOptions.Scheme);
        return NoContent();
    }
}
