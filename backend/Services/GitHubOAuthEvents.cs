using System.Globalization;
using System.Security.Claims;

using backend.Authorization;
using backend.Models;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.Http;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Services;

public class GitHubOAuthEvents(GitHubUserClient client, AuthService auth) : OAuthEvents
{
    public override async Task CreatingTicket(OAuthCreatingTicketContext context)
    {
        var user = await client.GetUserAsync(context.AccessToken!, context.HttpContext.RequestAborted);
        var account = await auth.ProvisionAccountAsync(user.Username, user.Email, context.HttpContext.RequestAborted);

        var identity = context.Identity!;
        identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, account.Id.ToString(CultureInfo.InvariantCulture)));
        identity.AddClaim(new Claim(ClaimTypes.Name, account.Username));
        identity.AddClaim(new Claim(ClaimTypes.Email, account.Email));
        identity.AddClaim(new Claim(ClaimTypes.Role, account is Admin ? Roles.Admin : Roles.User));
        identity.AddClaim(new Claim("urn:github:id", user.Id.ToString(CultureInfo.InvariantCulture)));

        if (user.Name is not null)
            identity.AddClaim(new Claim("urn:github:name", user.Name));
    }

    public override async Task TicketReceived(TicketReceivedContext context)
    {
        await context.HttpContext.SignInAsync(SessionOptions.Scheme, context.Principal!, new AuthenticationProperties
        {
            IsPersistent = true
        });

        context.Response.Redirect("/api/auth/me");
        context.HandleResponse();
    }

    public override Task RemoteFailure(RemoteFailureContext context)
    {
        context.Response.StatusCode = StatusCodes.Status502BadGateway;
        context.Response.ContentType = "text/plain; charset=utf-8";
        context.HandleResponse();
        return context.Response.WriteAsync(context.Failure?.Message ?? "GitHub authentication failed.");
    }
}
