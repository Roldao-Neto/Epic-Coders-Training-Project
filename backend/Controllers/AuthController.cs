using System.Globalization;
using System.Security.Claims;

using backend.Configuration;
using backend.Contracts;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    [HttpGet("login")]
    public IActionResult Login() => Challenge(GitHubOptions.Scheme);

    [Authorize]
    [HttpGet("me")]
    public ActionResult<MeResponse> Me() => new MeResponse(
        int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!, CultureInfo.InvariantCulture),
        User.FindFirstValue(ClaimTypes.Name)!,
        User.FindFirstValue(ClaimTypes.Email)!,
        User.FindFirstValue(ClaimTypes.Role)!,
        User.FindFirstValue("urn:github:name"));

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(SessionOptions.Scheme);
        return NoContent();
    }
}
