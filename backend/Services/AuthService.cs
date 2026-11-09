using backend.Data;
using backend.Models;
using Microsoft.EntityFrameworkCore;

namespace backend.Services;

public class AccountDeactivatedException() : Exception("The account is deactivated.");

public class AuthService(AppDbContext db)
{
    private const int UsernameMaxLength = 39;

    public async Task<Account> ProvisionAccountAsync(string username, string email, CancellationToken cancellationToken = default)
    {
        var account = await db.Set<Account>().SingleOrDefaultAsync(a => a.Email == email, cancellationToken);

        if (account is null)
        {
            var user = new User
            {
                Username = await ResolveUsernameAsync(username, cancellationToken),
                Email = email,
                CreationDate = DateTime.UtcNow,
                Metrics = new Metric()
            };

            db.Users.Add(user);
            account = user;
        }
        else if (account.DeletedWhen is not null)
        {
            throw new AccountDeactivatedException();
        }
        else
        {
            account.LastLogin = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(cancellationToken);
        return account;
    }

    private async Task<string> ResolveUsernameAsync(string username, CancellationToken cancellationToken)
    {
        for (var suffix = 0; ; suffix++)
        {
            var suffixText = suffix == 0 ? string.Empty : $"-{suffix}";
            var candidate = string.Concat(username.AsSpan(0, Math.Min(username.Length, UsernameMaxLength - suffixText.Length)), suffixText);

            if (!await db.Set<Account>().AnyAsync(a => a.Username == candidate, cancellationToken))
                return candidate;
        }
    }
}
