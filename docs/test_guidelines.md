# Test Guidelines

## Rules

- Manual endpoint checks live in the Bruno collection under `bruno/`; automated tests never call real external services (GitHub).

## xUnit

`backend/tests/EpicCoders.Tests` covers `AuthService` provisioning (EF InMemory), `GitHubUserClient` (fake HTTP handler), the `api/auth/login` challenge, and the `api/auth/callback` round-trip (account provisioning plus session cookie issuance), the last two through `WebApplicationFactory`. The callback round-trip also authenticates the issued session cookie and asserts the `Role` claim: `user` for a new account and `admin` for a pre-seeded `Admin`. No database or GitHub credentials are needed.

```bash
cd backend
dotnet test tests/EpicCoders.Tests
```

## Bruno

The `Local` environment targets `http://localhost:5254` (the backend `http` profile); `GitHub:ClientId` must be set with user-secrets beforehand.

```bash
npm install -g @usebruno/cli
cd bruno
bru run auth --env Local
```

`auth/login` asserts the challenge redirect to `github.com/login/oauth/authorize`. The callback round-trip needs real credentials and a browser: see `bruno/auth/callback.md`.
