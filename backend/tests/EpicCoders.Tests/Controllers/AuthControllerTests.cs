using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;

namespace EpicCoders.Tests.Controllers;

public class AuthControllerTests
{
    [Fact]
    public async Task Login_ChallengesGitHub()
    {
        using var baseFactory = new WebApplicationFactory<Program>();
        using var factory = baseFactory
            .WithWebHostBuilder(builder => builder
                .UseSetting("GitHub:ClientId", "test-client-id")
                .UseSetting("GitHub:ClientSecret", "test-client-secret"));
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        var response = await client.GetAsync("/api/auth/login");

        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        var location = Assert.IsType<Uri>(response.Headers.Location);
        Assert.Equal("https://github.com/login/oauth/authorize", $"{location.Scheme}://{location.Host}{location.AbsolutePath}");

        var query = QueryHelpers.ParseQuery(location.Query);
        Assert.Equal("test-client-id", query["client_id"]);
        Assert.Equal("code", query["response_type"]);
        Assert.Equal("/api/auth/callback", new Uri(query["redirect_uri"]!).AbsolutePath);
        Assert.False(string.IsNullOrEmpty(query["state"]));
        Assert.Contains("read:user", query["scope"].ToString());
        Assert.Contains("user:email", query["scope"].ToString());
    }
}
