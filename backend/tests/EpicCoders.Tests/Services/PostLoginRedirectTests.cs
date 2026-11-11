using backend.Configuration;
using backend.Services;

using Microsoft.Extensions.Options;

namespace EpicCoders.Tests.Services;

public class PostLoginRedirectTests
{
    private const string FrontendUrl = "http://localhost:5173/";

    private static PostLoginRedirect Create(string url) =>
        new(Options.Create(new FrontendOptions { Url = url }));

    [Theory]
    [InlineData(null)]
    [InlineData("/questions")]
    public void Unset_RedirectsToApiFallback(string? returnUrl)
    {
        var redirect = Create("");

        Assert.False(redirect.IsConfigured);
        Assert.Equal(PostLoginRedirect.ApiFallback, redirect.ForSuccess(returnUrl));
    }

    [Fact]
    public void Configured_WithoutReturnUrl_RedirectsToFrontendUrl()
    {
        var redirect = Create(FrontendUrl);

        Assert.True(redirect.IsConfigured);
        Assert.Equal(FrontendUrl, redirect.ForSuccess(null));
    }

    [Fact]
    public void Configured_SafeReturnUrl_IsResolvedAgainstFrontendOrigin()
    {
        Assert.Equal(
            "http://localhost:5173/questions?tab=solved",
            Create(FrontendUrl).ForSuccess("/questions?tab=solved"));
    }

    [Fact]
    public void Configured_ReturnUrl_IgnoresFrontendPath()
    {
        Assert.Equal("http://localhost:5173/teams", Create("http://localhost:5173/app/").ForSuccess("/teams"));
    }

    public static TheoryData<string> UnsafeReturnUrls => new()
    {
        "//evil.com",
        "/\\evil.com",
        "/\t/evil.com",
        "https://evil.com",
        "evil.com",
        "/a\\b",
        " /x",
        "",
        "/" + new string('a', 2048),
    };

    [Theory]
    [MemberData(nameof(UnsafeReturnUrls))]
    public void Configured_UnsafeReturnUrl_FallsBackToFrontendUrl(string returnUrl)
    {
        Assert.Equal(FrontendUrl, Create(FrontendUrl).ForSuccess(returnUrl));
    }

    [Fact]
    public void ForFailure_AddsLoginErrorQuery()
    {
        Assert.Equal(
            "http://localhost:5173/?loginError=deactivated",
            Create(FrontendUrl).ForFailure(LoginErrors.Deactivated));
    }
}
