using System.Globalization;
using System.Security.Claims;

using backend.Data;
using backend.Models;

using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class SessionValidator(AppDbContext db)
{
    public async Task<bool> IsAccountActiveAsync(ClaimsPrincipal principal, CancellationToken cancellationToken = default)
    {
        if (!int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), NumberStyles.None, CultureInfo.InvariantCulture, out var accountId))
            return false;

        return await db.Set<Account>().AnyAsync(a => a.Id == accountId && a.DeletedWhen == null, cancellationToken);
    }
}
