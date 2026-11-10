using System.Net;
using System.Text;
using System.Text.RegularExpressions;

using backend.Extensions;

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace EpicCoders.Tests.Controllers;

public partial class EndpointAuthorizationTests
{
    private static readonly string[] ExpectedAnonymousEndpoints =
    [
        "GET api/auth/login",
        "GET api/roadmaps",
        "GET api/roadmaps/{id:int}"
    ];

    private sealed record ControllerEndpoint(string Method, string Template, bool IsAnonymous, bool RequiresAdmin)
    {
        public string Key => $"{Method} {Template}";

        public string Path => RouteParameter().Replace(Template, "1");
    }

    [GeneratedRegex(@"\{[^}]+\}")]
    private static partial Regex RouteParameter();

    private static List<ControllerEndpoint> ControllerEndpoints(WebApplicationFactory<Program> factory) =>
        factory.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Where(endpoint => endpoint.Metadata.GetMetadata<ControllerActionDescriptor>()
                ?.ControllerTypeInfo.Assembly == typeof(Program).Assembly)
            .SelectMany(endpoint => endpoint.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods
                .Select(method => new ControllerEndpoint(
                    method,
                    endpoint.RoutePattern.RawText!,
                    endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null,
                    endpoint.Metadata.GetOrderedMetadata<AuthorizeAttribute>()
                        .Any(authorize => authorize.Policy == AuthorizationExtensions.AdminPolicy))))
            .ToList();

    private static HttpRequestMessage RequestFor(ControllerEndpoint endpoint)
    {
        var request = new HttpRequestMessage(new HttpMethod(endpoint.Method), "/" + endpoint.Path);
        if (endpoint.Method is "POST" or "PUT" or "PATCH")
            request.Content = new StringContent("{}", Encoding.UTF8, "application/json");
        return request;
    }

    private static async Task<List<string>> UnexpectedStatusesAsync(
        HttpClient client, IEnumerable<ControllerEndpoint> endpoints, HttpStatusCode expected)
    {
        var failures = new List<string>();
        foreach (var endpoint in endpoints)
        {
            using var request = RequestFor(endpoint);
            var response = await client.SendAsync(request);
            if (response.StatusCode != expected)
                failures.Add($"{endpoint.Key} answered {(int)response.StatusCode}, expected {(int)expected}");
        }

        return failures;
    }

    [Fact]
    public void RouteTable_ContainsControllerEndpoints()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        Assert.NotEmpty(ControllerEndpoints(factory));
    }

    [Fact]
    public void AnonymousEndpoints_AreExactlyTheDocumentedOnes()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var anonymous = ControllerEndpoints(factory)
            .Where(endpoint => endpoint.IsAnonymous)
            .Select(endpoint => endpoint.Key)
            .Order();

        Assert.Equal(ExpectedAnonymousEndpoints.Order(), anonymous);
    }

    [Fact]
    public async Task EveryNonAnonymousEndpoint_WithoutSession_ReturnsUnauthorized()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);

        var failures = await UnexpectedStatusesAsync(
            client,
            ControllerEndpoints(factory).Where(endpoint => !endpoint.IsAnonymous),
            HttpStatusCode.Unauthorized);

        Assert.True(failures.Count == 0, string.Join(Environment.NewLine, failures));
    }

    [Fact]
    public async Task EveryAdminEndpoint_ForUser_ReturnsForbidden()
    {
        using var factory = AuthTestFactory.Create();
        using var client = AuthTestFactory.CreateClient(factory);
        await AuthTestFactory.CompleteLoginAsync(client);

        var adminEndpoints = ControllerEndpoints(factory).Where(endpoint => endpoint.RequiresAdmin).ToList();
        Assert.NotEmpty(adminEndpoints);

        var failures = await UnexpectedStatusesAsync(client, adminEndpoints, HttpStatusCode.Forbidden);

        Assert.True(failures.Count == 0, string.Join(Environment.NewLine, failures));
    }
}
