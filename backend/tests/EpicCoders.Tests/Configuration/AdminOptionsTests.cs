using System.Net;

using backend.Configuration;

using EpicCoders.Tests.Controllers;

using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Configuration;

public class AdminOptionsTests
{
    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(" , ")]
    public void BlankList_ListsNothing(string emails)
    {
        var options = new AdminOptions { Emails = emails };

        Assert.Empty(options.ListedEmails);
        Assert.False(options.IsListed("a@example.com"));
    }

    [Fact]
    public void List_IsTrimmedAndCaseInsensitive()
    {
        var options = new AdminOptions { Emails = " A@Example.com ,b@example.com," };

        Assert.Equal(2, options.ListedEmails.Count);
        Assert.True(options.IsListed("a@EXAMPLE.com "));
        Assert.True(options.IsListed("b@example.com"));
        Assert.False(options.IsListed("c@example.com"));
    }

    [Fact]
    public void Startup_RejectsInvalidEmails()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseSetting("Admin:Emails", "not-an-email"));

        var exception = Record.Exception(() => factory.CreateClient());

        var unwrapped = exception is AggregateException aggregate ? aggregate.InnerException : exception;
        Assert.IsType<OptionsValidationException>(unwrapped);
    }

    [Fact]
    public async Task Startup_AcceptsValidEmails()
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseSetting("Admin:Emails", "admin@example.com"));
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
