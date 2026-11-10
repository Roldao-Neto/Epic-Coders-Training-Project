# Backend Guidelines

## Rules:

- No hard deletes. Deletion is always soft: set the nullable `DeletedWhen` and keep the row and its references (audit, moderation and legal evidence).
- Account deletion is deactivation: revoke login and the GitHub OAuth link, keep the account's content and references.
- Deleted comments stay in the thread: the row is kept, the text is never returned, and the API renders `[comentário removido]` in its place.
- Migrations must be always auto-generated and never written from scratch.

## Program.cs

- `Program.cs` is the composition root only: service registration, middleware order, `app.Run()`. No business, protocol, or I/O logic.
- Framework wiring lives in `backend/Extensions/` as `AddXxx` extension methods; config sections bind to typed options in `backend/Configuration/`, validated on startup.
- Services own the logic (`backend/Services/`); controllers only translate between HTTP and service calls.

## Configuration

- `GitHub:ClientId` and `GitHub:ClientSecret` are never committed. Locally set them with `dotnet user-secrets set "GitHub:ClientId" <value>` (same for `ClientSecret`); deployments use the `GitHub__ClientId` / `GitHub__ClientSecret` environment variables.
- `GitHub:CallbackPath` is `/api/auth/callback` and must match the callback URL registered in the GitHub OAuth app.

## Authentication

- `GET /api/auth/login` challenges the `GitHub` OAuth 2.0 scheme, registered by `AddGitHubAuthentication` (`backend/Extensions/AuthenticationExtensions.cs`).
- `AddSessionAuthentication` registers the `Session` cookie scheme as the default; `SessionOptions` (`backend/Configuration/SessionOptions.cs`) fixes the cookie name `EpicCoders.Session`, sliding 7-day expiry and the `HttpOnly` / `SameSite=Lax` defaults. `SessionTicketStore` (`backend/Services/SessionTicketStore.cs`) is the cookie `SessionStore`: tickets live in the `SessionTickets` table and the cookie carries only the ticket key; expired rows are deleted when read. Cookie events answer `401` for a missing or invalid session and `403` for an access-denied result instead of redirecting to a login page. `Program.cs` calls it after `AddGitHubAuthentication`.
- `GET /api/auth/me` returns the session claims as `MeResponse` (`id`, `username`, `email`, `role`, `githubName`); no database access.
- `POST /api/auth/logout` signs out of `Session` and answers `204`, deleting the `SessionTickets` row and expiring the cookie; a replayed cookie answers `401`.
- `AddAuthorizationPolicies` (`backend/Extensions/AuthorizationExtensions.cs`) registers the `Admin` policy (`RequireRole(Roles.Admin)`); "Admin" is the `AuthorizationExtensions.AdminPolicy` constant. `Program.cs` calls it after `AddSessionAuthentication`.
- Every endpoint requires a session by default (fallback policy `RequireAuthenticatedUser`); only `GET /api/auth/login` is `[AllowAnonymous]`, and a new anonymous endpoint must opt out the same way. Admin-only endpoints use `[Authorize(Policy = AuthorizationExtensions.AdminPolicy)]`.
- On every authenticated request `SessionValidator` (`backend/Services/SessionValidator.cs`) checks the account still exists and has no `DeletedWhen`; otherwise the session is rejected (`401`) and its `SessionTickets` row deleted.
- `GitHubOptions` (`backend/Configuration/GitHubOptions.cs`) binds the `GitHub` section and fails startup when `ClientId` or `ClientSecret` is missing.
- The scheme handles `GitHub:CallbackPath`; `GitHubOAuthEvents` (`backend/Services/GitHubOAuthEvents.cs`) provisions the account, maps the claims (`NameIdentifier` = account id, `Name` = account username, `Email` = account email, `Role` = `user` or `admin` per the account type (`backend/Authorization/Roles.cs`), `urn:github:id` = GitHub id, `urn:github:name` = profile name), signs the principal into `Session` with `IsPersistent = true` and answers 302 to `/api/auth/me`; a remote failure answers `502` with the error message.
- `GitHubUserClient` (`backend/Services/GitHubUserClient.cs`) reads `/user` and falls back to the primary verified `/user/emails` entry.
- Accounts are matched by `Email`: an existing account only gets `LastLogin` refreshed; a new one is created as `User` (never `Admin`) with a fresh `Metric`; a username collision gets a numeric suffix.
- Admin accounts exist only by manually updating `Accounts.AccountType` to `admin` in the database for the MVP; no endpoint or flow grants the role. The role lives in the stored session ticket, so a change takes effect at the next login.
- Accounts with `DeletedWhen` set are refused.
- Manual checks live in the Bruno collection under `bruno/`; `auth/login` asserts the GitHub challenge redirect, `auth/callback.md` covers the session cookie, and `auth/me` / `auth/logout` send the `sessionCookie` secret env var and assert `200` / `204` with it, `401` without a redirect when it is empty.

## Errors

Services throw the domain exceptions in `backend/Services/DomainExceptions.cs`; `DomainExceptionFilter` (`backend/Controllers/`) answers them as `ProblemDetails`: `InvalidInputException` → `400`, `ForbiddenException` → `403`, `NotFoundException` → `404`, `ConflictException` → `409`. Request DTO validation (`[Required]`, `[MaxLength]`) answers `400` before the service runs. Controllers read the caller id with `User.GetAccountId()` (`backend/Authorization/ClaimsPrincipalExtensions.cs`).

## Teams

`TeamsController` → `TeamService`. Bodies use `TeamNameRequest` (`name`, max 64 characters); responses use `TeamResponse` (`id`, `name`, `creationDate`, `creatorId`, `managerId`, `members[]` of `id` / `username`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/teams` | `201` + `Location` | caller becomes creator, manager and first member; `409` if already in a team |
| `GET /api/teams` | `200` | active teams, ordered by id |
| `GET /api/teams/{id}` | `200` | `404` if missing or disbanded |
| `PUT /api/teams/{id}` | `200` | rename; manager only |
| `DELETE /api/teams/{id}` | `204` | soft disband (`DeletedWhen`), members freed; manager only |
| `PUT /api/teams/{id}/manager` | `200` | body `ManagerTransferRequest` (`userId`); manager only; `409` if the target is not a member or is the caller |
| `POST /api/teams/{id}/members` | `200` | caller joins; `409` if already in a team or the team has `TeamService.MaxMembers` (3) |
| `DELETE /api/teams/{id}/members/me` | `204` | caller leaves; `409` if not a member or the manager |

- Only `User` accounts belong to teams; an `Admin` caller gets `403`.
- Names are trimmed; blank names answer `400`.
- Joining is open: any user without a team may join any active team with a free slot.
- The manager cannot leave; transfer management or disband first.
- Known limit: concurrent joins can exceed the cap (no row lock yet, phase 4).
- `Creator` never changes; only `Manager` moves.
- A disbanded team keeps its row, `Creator` and `Manager`; members' `TeamId` is cleared so they can join another team.

## Schema Conventions

Configurations live in `backend/Data/Configurations/`, one per entity, applied by `AppDbContext` via `ApplyConfigurationsFromAssembly`. Every relationship is declared exactly once with a named shadow FK (`<Navigation>Id`); nothing relies on EF conventions.

- TPH: `Account` maps to `Accounts`; discriminator column `AccountType` with values `user` (`User`) and `admin` (`Admin`).
- Delete behavior: `Restrict` on every FK. Join tables hold plain links (no soft-delete columns) and only unliking/unjoining removes rows there.
- Unique indexes: `Accounts.Username`, `Accounts.Email`.
- `SessionTickets`: PK `Key` (GUID string), `Value` (`bytea`, serialized ticket), `IssuedUtc`, `ExpiresUtc` (indexed); no FK to `Accounts`.
- One-to-one `Metric` owners use unique shadow FKs: `Metrics.UserId`, `Metrics.TeamId`, `Metrics.QuestionId`.
- Strings: every string column is `text`; `HasMaxLength` is declared only in `Accounts`, where the limit comes from outside the system. Limits on free text (`Team.Name`, titles, `Comment.Text`, paths, URLs) belong to request validation.

| Column | Length | Reason |
| --- | --- | --- |
| `Accounts.AccountType` | 8 | TPH discriminator |
| `Accounts.Username` | 39 | GitHub username limit |
| `Accounts.Email` | 254 | RFC 5321 address limit |

Join tables (composite PK):

| Table | PK columns |
| --- | --- |
| `QuestionSolved` | `UserId`, `QuestionId` |
| `QuestionTried` | `UserId`, `QuestionId` |
| `QuestionLikes` | `QuestionId`, `UserId` |
| `QuestionDislikes` | `QuestionId`, `UserId` |
| `VideoLikes` | `VideoId`, `UserId` |
| `VideoDislikes` | `VideoId`, `UserId` |
| `StudyGroupMembers` | `StudyGroupId`, `UserId` |

Npgsql defaults: `string` → `text`, `DateTime` → `timestamptz` (services write UTC), `TimeSpan` → `interval`.

## Future Rules (not in the MVP):

- PII anonymization for deactivated accounts (username, email); content is never erased.

## References

- Class Diagram for Backend: `docs/class_diagram.md`
