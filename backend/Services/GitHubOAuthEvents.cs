using System.Globalization;
using System.Security.Claims;

using backend.Authorization;
using backend.Models;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Services;

public class GitHubOAuthEvents(
    GitHubUserClient client,
    AuthService auth,
    PostLoginRedirect redirect,
    ILogger<GitHubOAuthEvents> logger) : OAuthEvents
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

        context.Response.Redirect(context.ReturnUri ?? redirect.ForSuccess(null));
        context.HandleResponse();
    }

    public override async Task RemoteFailure(RemoteFailureContext context)
    {
        logger.LogWarning(context.Failure, "GitHub authentication failed");

        if (redirect.IsConfigured)
        {
            var reason = context.Failure is AccountDeactivatedException ? LoginErrors.Deactivated : LoginErrors.Failed;
            context.Response.Redirect(redirect.ForFailure(reason));
            context.HandleResponse();
            return;
        }

        var (status, detail) = context.Failure is AccountDeactivatedException
            ? (StatusCodes.Status403Forbidden, context.Failure.Message)
            : (StatusCodes.Status502BadGateway, "GitHub authentication failed.");

        context.Response.StatusCode = status;
        context.HandleResponse();

        await context.HttpContext.RequestServices.GetRequiredService<IProblemDetailsService>().TryWriteAsync(
            new ProblemDetailsContext
            {
                HttpContext = context.HttpContext,
                ProblemDetails = new ProblemDetails { Status = status, Detail = detail }
            });
    }
}
