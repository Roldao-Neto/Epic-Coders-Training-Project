using backend.Configuration;
using backend.Data;
using backend.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace backend.Services;

public class AccountDeactivatedException() : Exception("The account is deactivated.");

public class AuthService(
    AppDbContext db,
    IOptions<AdminOptions> adminOptions,
    IAccountTypeConverter accountTypeConverter,
    ILogger<AuthService> logger)
{
    private const int UsernameMaxLength = 39;

    public async Task<Account> ProvisionAccountAsync(string username, string email, CancellationToken cancellationToken = default)
    {
        var account = await db.Set<Account>().SingleOrDefaultAsync(a => a.Email == email, cancellationToken);

        if (account is null)
        {
            account = adminOptions.Value.IsListed(email)
                ? new Admin
                {
                    Username = await ResolveUsernameAsync(username, cancellationToken),
                    Email = email,
                    CreationDate = DateTime.UtcNow
                }
                : new User
                {
                    Username = await ResolveUsernameAsync(username, cancellationToken),
                    Email = email,
                    CreationDate = DateTime.UtcNow,
                    Metrics = new Metric()
                };

            db.Add(account);
        }
        else if (account.DeletedWhen is not null)
        {
            throw new AccountDeactivatedException();
        }
        else
        {
            if (account is User && adminOptions.Value.IsListed(email))
                account = await PromoteToAdminIfEligibleAsync(account, cancellationToken);

            account.LastLogin = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(cancellationToken);
        return account;
    }

    private async Task<Account> PromoteToAdminIfEligibleAsync(Account user, CancellationToken cancellationToken)
    {
        var id = user.Id;
        var hasTeamOrStudyGroupLinks =
            await db.Teams.AnyAsync(t => t.Creator.Id == id || t.Manager.Id == id || t.Members.Any(m => m.Id == id), cancellationToken)
            || await db.StudyGroups.AnyAsync(g => g.Creator.Id == id || g.Manager.Id == id || g.Members.Any(m => m.Id == id), cancellationToken);

        if (hasTeamOrStudyGroupLinks)
        {
            logger.LogWarning("Account {AccountId} is listed in Admin:Emails but holds team or study-group links; kept as user", id);
            return user;
        }

        await accountTypeConverter.ConvertUserToAdminAsync(id, cancellationToken);
        db.ChangeTracker.Clear();
        logger.LogInformation("Account {AccountId} promoted to admin from Admin:Emails", id);
        return await db.Set<Account>().SingleAsync(a => a.Id == id, cancellationToken);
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
