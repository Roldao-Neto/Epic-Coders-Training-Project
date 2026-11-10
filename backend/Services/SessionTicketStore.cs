using backend.Data;
using backend.Models;

using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.DependencyInjection;

using SessionOptions = backend.Configuration.SessionOptions;

namespace backend.Services;

/// <summary>
/// EF-backed <see cref="ITicketStore"/>: session tickets live in the <c>SessionTickets</c> table
/// and the cookie carries only its key, so <c>SignOutAsync</c> truly invalidates the session.
/// </summary>
public class SessionTicketStore(IServiceScopeFactory scopeFactory) : ITicketStore
{
    public async Task<string> StoreAsync(AuthenticationTicket ticket)
    {
        var key = Guid.NewGuid().ToString();

        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.SessionTickets.Add(new SessionTicket
        {
            Key = key,
            Value = TicketSerializer.Default.Serialize(ticket),
            IssuedUtc = TicketTimestamp(ticket.Properties.IssuedUtc),
            ExpiresUtc = TicketTimestamp(ticket.Properties.ExpiresUtc)
        });
        await db.SaveChangesAsync();

        return key;
    }

    public async Task RenewAsync(string key, AuthenticationTicket ticket)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var row = await db.SessionTickets.FindAsync([key]);
        if (row is null)
            return;

        row.Value = TicketSerializer.Default.Serialize(ticket);
        row.ExpiresUtc = TicketTimestamp(ticket.Properties.ExpiresUtc);
        await db.SaveChangesAsync();
    }

    public async Task<AuthenticationTicket?> RetrieveAsync(string key)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var row = await db.SessionTickets.FindAsync([key]);
        if (row is null)
            return null;

        if (row.ExpiresUtc <= DateTime.UtcNow)
        {
            db.SessionTickets.Remove(row);
            await db.SaveChangesAsync();
            return null;
        }

        return TicketSerializer.Default.Deserialize(row.Value);
    }

    public async Task RemoveAsync(string key)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var row = await db.SessionTickets.FindAsync([key]);
        if (row is null)
            return;

        db.SessionTickets.Remove(row);
        await db.SaveChangesAsync();
    }

    private static DateTime TicketTimestamp(DateTimeOffset? timestamp) =>
        (timestamp ?? DateTimeOffset.UtcNow.Add(SessionOptions.SlidingExpiration)).UtcDateTime;
}
