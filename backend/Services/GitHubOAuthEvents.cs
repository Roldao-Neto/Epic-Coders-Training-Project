using System.Globalization;
using System.Security.Claims;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OAuth;

namespace backend.Services;

public class GitHubOAuthEvents(GitHubUserClient client, AuthService auth) : OAuthEvents
{
    public override async Task CreatingTicket(OAuthCreatingTicketContext context)
    {
        var user = await client.GetUserAsync(context.AccessToken!, context.HttpContext.RequestAborted);
        await auth.ProvisionAccountAsync(user.Username, user.Email, context.HttpContext.RequestAborted);

        var identity = context.Identity!;
        identity.AddClaim(new Claim(ClaimTypes.NameIdentifier, user.Id.ToString(CultureInfo.InvariantCulture)));
        identity.AddClaim(new Claim(ClaimTypes.Name, user.Username));
        identity.AddClaim(new Claim(ClaimTypes.Email, user.Email));

        if (user.Name is not null)
            identity.AddClaim(new Claim("urn:github:name", user.Name));
    }

    public override Task TicketReceived(TicketReceivedContext context)
    {
        context.Response.Redirect("/");
        context.HandleResponse();
        return Task.CompletedTask;
    }

    public override Task RemoteFailure(RemoteFailureContext context)
    {
        context.Response.Redirect("/");
        context.HandleResponse();
        return Task.CompletedTask;
    }
}
