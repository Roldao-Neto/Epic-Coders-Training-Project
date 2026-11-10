using System.Globalization;
using System.Security.Claims;

namespace backend.Authorization;

public static class ClaimsPrincipalExtensions
{
    public static int GetAccountId(this ClaimsPrincipal principal) =>
        int.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!, CultureInfo.InvariantCulture);
}
