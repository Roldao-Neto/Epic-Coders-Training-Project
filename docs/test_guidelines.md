# Test Guidelines

## Rules

- Manual endpoint checks live in the Bruno collection under `bruno/`; automated tests never call real external services (GitHub).

## xUnit

`backend/tests/EpicCoders.Tests` covers `AuthService` provisioning (EF InMemory), `GitHubUserClient` (fake HTTP handler), and the auth endpoints through `WebApplicationFactory`: the `api/auth/login` challenge, the `api/auth/callback` round-trip (account provisioning plus session cookie issuance), and `api/auth/me` / `api/auth/logout`. The callback round-trip also authenticates the issued session cookie and asserts the `Role` claim: `user` for a new account and `admin` for a pre-seeded `Admin`. The session tests check `me` returns the account claims (`user` and `admin`), answers `401` (not `302`) without a cookie, and that `logout` answers `204`, expires `EpicCoders.Session` and makes the following `me` return `401`, even when the old cookie value is replayed. A callback failure answers `502`. `ProtectedRoutesTests` mounts a test-only `ProbeController` and checks the fallback policy (`401` anonymous, `200` with a session), the `Admin` policy (`401` / `403` for `user` / `200` for `admin`), that a session of an account deactivated after login answers `401` and loses its ticket row; `AuthControllerTests` covers `login` staying anonymous. `AuthTestFactory` holds the shared fake-GitHub setup and `CompleteLoginAsync` round-trip. No database or GitHub credentials are needed.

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

`auth/login` asserts the challenge redirect to `github.com/login/oauth/authorize`. `auth/me` and `auth/logout` send `Cookie: EpicCoders.Session={{sessionCookie}}` and assert `200` / `204` when the `Local` secret var `sessionCookie` is set, otherwise `401` with no redirect. Getting a session cookie needs real credentials and a browser: see `bruno/auth/callback.md`.
