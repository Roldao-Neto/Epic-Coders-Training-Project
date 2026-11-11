using System.Net;

using EpicCoders.Tests.Controllers;

using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Configuration;

public class FrontendOptionsTests
{
    [Theory]
    [InlineData("not-a-url")]
    [InlineData("/relative")]
    [InlineData("ftp://localhost/")]
    [InlineData("http://user@localhost:5173/")]
    [InlineData("http://localhost:5173/?a=1")]
    [InlineData("http://localhost:5173/#x")]
    public void Startup_RejectsInvalidUrl(string url)
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseSetting("Frontend:Url", url));

        var exception = Record.Exception(() => factory.CreateClient());

        var unwrapped = exception is AggregateException aggregate ? aggregate.InnerException : exception;
        Assert.IsType<OptionsValidationException>(unwrapped);
    }

    [Theory]
    [InlineData("")]
    [InlineData("http://localhost:5173/")]
    public async Task Startup_AcceptsValidUrl(string url)
    {
        using var baseFactory = AuthTestFactory.Create();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder.UseSetting("Frontend:Url", url));
        using var client = AuthTestFactory.CreateClient(factory);

        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
