using backend.Configuration;

using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace backend.Services;

public static class LoginErrors
{
    public const string Deactivated = "deactivated";
    public const string Failed = "failed";
}

public sealed class PostLoginRedirect(IOptions<FrontendOptions> options)
{
    public const string ApiFallback = "/api/auth/me";

    private const int ReturnUrlMaxLength = 2048;

    private readonly FrontendOptions frontend = options.Value;

    public bool IsConfigured => frontend.IsConfigured;

    public string ForSuccess(string? returnUrl)
    {
        if (!IsConfigured)
            return ApiFallback;

        if (!IsSafeRelativePath(returnUrl))
            return frontend.Url;

        var frontendUri = new Uri(frontend.Url, UriKind.Absolute);
        var origin = new Uri(frontendUri.GetLeftPart(UriPartial.Authority));
        var target = new Uri(origin, returnUrl);

        var keepsOrigin = target.Scheme == frontendUri.Scheme
            && string.Equals(target.Host, frontendUri.Host, StringComparison.OrdinalIgnoreCase)
            && target.Port == frontendUri.Port;

        return keepsOrigin ? target.AbsoluteUri : frontend.Url;
    }

    public string ForFailure(string reason) =>
        QueryHelpers.AddQueryString(frontend.Url, "loginError", reason);

    private static bool IsSafeRelativePath(string? path)
    {
        if (string.IsNullOrEmpty(path) || path.Length > ReturnUrlMaxLength)
            return false;

        if (path[0] != '/')
            return false;

        if (path.Length > 1 && (path[1] == '/' || path[1] == '\\'))
            return false;

        return !path.Any(c => c == '\\' || char.IsControl(c) || char.IsWhiteSpace(c));
    }
}
