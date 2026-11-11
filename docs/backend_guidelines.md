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
- Services may accept request DTOs and return response DTOs (`TeamService` uses primitives and entities; both are accepted).
- Controllers read the caller id with `User.GetAccountId()` (`backend/Authorization/ClaimsPrincipalExtensions.cs`).
- Both csproj files set `TreatWarningsAsErrors`.

## Configuration

- `GitHub:ClientId` and `GitHub:ClientSecret` are never committed. Locally set them with `dotnet user-secrets set "GitHub:ClientId" <value>` (same for `ClientSecret`); deployments use the `GitHub__ClientId` / `GitHub__ClientSecret` environment variables; the container reads `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` from `.env`.
- `GitHub:CallbackPath` is `/api/auth/callback` and must match the callback URL registered in the GitHub OAuth app.
- `QuestionLimits:TitleMaxLength` (default `200`) and `QuestionLimits:PathMaxLength` (default `2048`) are placeholders pending the BOCA values; env vars `QuestionLimits__TitleMaxLength` / `QuestionLimits__PathMaxLength` (`.env`: `QUESTION_TITLE_MAX_LENGTH` / `QUESTION_PATH_MAX_LENGTH`, passed by `compose.yaml`).
- `Admin:Emails` (default empty) is a comma-separated list of GitHub emails, trimmed and matched case-insensitively, validated on startup; env var `Admin__Emails` (`.env`: `ADMIN_EMAILS`, passed by `compose.yaml`).
- `Frontend:Url` (default empty = redirect to `/api/auth/me`) is the post-login redirect target: an absolute http(s) URL without user info, query or fragment, validated on startup; env var `Frontend__Url` (`.env`: `FRONTEND_URL`, passed by `compose.yaml`).
- `Database:MigrateOnStartup` (default `false`) applies pending migrations at startup; `compose.yaml` sets it `true`.
- `Database:SeedOnStartup` (default `false`) creates the dev seed data after migrations; Development only, startup fails otherwise. Env var `Database__SeedOnStartup` (`.env`: `SEED_DEV_DATA`, passed by `compose.yaml`).
- `ConnectionStrings:Default`: `appsettings.Development.json` targets `localhost` for `dotnet run`; the container gets `ConnectionStrings__Default` pointing at `postgres_db` from `compose.yaml`.

## Authentication

- `GET /api/auth/login` challenges the `GitHub` OAuth 2.0 scheme, registered by `AddGitHubAuthentication` (`backend/Extensions/AuthenticationExtensions.cs`). Optional `returnUrl`: same-origin relative path only, unsafe values fall back to `Frontend:Url`; resolved by `PostLoginRedirect` (`backend/Services/PostLoginRedirect.cs`).
- `AddSessionAuthentication` registers the `Session` cookie scheme as the default; `SessionOptions` (`backend/Configuration/SessionOptions.cs`) fixes the cookie name `EpicCoders.Session`, sliding 7-day expiry and the `HttpOnly` / `SameSite=Lax` defaults. `SessionTicketStore` (`backend/Services/SessionTicketStore.cs`) is the cookie `SessionStore`: tickets live in the `SessionTickets` table and the cookie carries only the ticket key; expired rows are deleted when read. Cookie events answer `401` for a missing or invalid session and `403` for an access-denied result instead of redirecting to a login page. `Program.cs` calls it after `AddGitHubAuthentication`.
- `GET /api/auth/me` returns the session claims as `MeResponse` (`id`, `username`, `email`, `role`, `githubName`); no database access.
- `POST /api/auth/logout` signs out of `Session` and answers `204`, deleting the `SessionTickets` row and expiring the cookie; a replayed cookie answers `401`.
- `AddAuthorizationPolicies` (`backend/Extensions/AuthorizationExtensions.cs`) registers the `Admin` policy (`RequireRole(Roles.Admin)`); "Admin" is the `AuthorizationExtensions.AdminPolicy` constant. `Program.cs` calls it after `AddSessionAuthentication`.
- Every endpoint requires a session by default (fallback policy `RequireAuthenticatedUser`); only `GET /api/auth/login`, `GET /api/roadmaps`, `GET /api/roadmaps/{id}`, `/health`, `/openapi/v1.json` and `/swagger` are anonymous (`[AllowAnonymous]` or middleware), and a new anonymous endpoint must opt out the same way. Admin-only endpoints use `[Authorize(Policy = AuthorizationExtensions.AdminPolicy)]`.
- On every authenticated request `SessionValidator` (`backend/Services/SessionValidator.cs`) checks the account still exists and has no `DeletedWhen`; otherwise the session is rejected (`401`) and its `SessionTickets` row deleted.
- `GitHubOptions` (`backend/Configuration/GitHubOptions.cs`) binds the `GitHub` section and fails startup when `ClientId` or `ClientSecret` is missing.
- The scheme handles `GitHub:CallbackPath`; `GitHubOAuthEvents` (`backend/Services/GitHubOAuthEvents.cs`) provisions the account, maps the claims (`NameIdentifier` = account id, `Name` = account username, `Email` = account email, `Role` = `user` or `admin` per the account type (`backend/Authorization/Roles.cs`), `urn:github:id` = GitHub id, `urn:github:name` = profile name), signs the principal into `Session` with `IsPersistent = true` and answers 302 to `Frontend:Url` (or the `returnUrl`) when set, otherwise to `/api/auth/me`; failures (logged) redirect to `Frontend:Url?loginError=deactivated|failed` when set, otherwise `403` (deactivated account) / `502` (generic `detail`) `ProblemDetails`.
- `GitHubUserClient` (`backend/Services/GitHubUserClient.cs`) reads `/user` and falls back to the primary verified `/user/emails` entry.
- Accounts are matched by `Email`: an existing account gets `LastLogin` refreshed (a listed `User` may also be promoted, next bullet); a new one is created as `Admin` when its email is in `Admin:Emails`, otherwise as `User` with a fresh `Metric`, and its `LastLogin` stays empty until its next login; a username collision gets a numeric suffix.
- A listed existing `User` without team or study-group links (disbanded included) is converted at login by `PostgresAccountTypeConverter` (`backend/Services/AccountTypeConverter.cs`): it deletes its `Metrics`, likes / dislikes and solved / tried rows and clears `VideoBannedWhen`, keeping its authored content. A listed user with such links stays `User` and a warning is logged. Removing an email never demotes (manual SQL edit of `Accounts.AccountType`). The role is fixed in the session at login: changes apply at the next login and other open sessions keep their old role until then.
- Accounts with `DeletedWhen` set are refused.
- Manual checks live in the Bruno collection under `bruno/`; `auth/login` asserts the GitHub challenge redirect, `auth/callback.md` covers the session cookie, and `auth/me` / `auth/logout` send the `sessionCookie` secret env var and assert `200` / `204` with it, `401` without a redirect when it is empty.

## Errors

Services throw the domain exceptions in `backend/Services/DomainExceptions.cs`. `AddErrorHandling` / `UseErrorHandling` (`backend/Extensions/ErrorHandlingExtensions.cs`, `UseErrorHandling` first in the pipeline) register the handlers in `backend/Middleware/`, evaluated in this order:

| Handler | Answers |
| --- | --- |
| `DomainExceptionHandler` | `InvalidInputException` `400`, `ForbiddenException` `403`, `NotFoundException` `404`, `ConflictException` `409`, with the exception message as `detail`; an unmapped `DomainException` subclass falls through to `500` |
| `DatabaseConflictExceptionHandler` | `409` for Postgres unique violations and `DbUpdateConcurrencyException`; logged as warning |
| `UnhandledExceptionHandler` | `500` with a generic `detail`; the exception is only logged |

Bodiless error statuses (`401`, `403`, unknown route `404`, `405`, `415`) get a `ProblemDetails` body via `UseStatusCodePages`. Every error body is `application/problem+json` with `traceId`. Request DTO validation (`[Required]`, `[MaxLength]`) answers `400` before the service runs.

## API Documentation

`AddApiDocumentation` / `UseApiDocumentation` (`backend/Extensions/ApiDocumentationExtensions.cs`) serve the document at `/openapi/v1.json` (`Microsoft.AspNetCore.OpenApi`) and the UI at `/swagger` (`Swashbuckle.AspNetCore.SwaggerUI`). Development only and anonymous; `UseApiDocumentation` runs before `UseAuthentication` because the fallback policy would answer `401` to `/swagger` otherwise. Outside Development the paths answer `404` with a session and `401` without one. "Try it out" uses the browser's `EpicCoders.Session` cookie after logging in at `/api/auth/login` in the same browser.

## Docker

- `backend/Dockerfile` builds on `sdk:10.0.403` and runs on `aspnet:10.0.14` as the non-root `app` user; port `8080` is published on `${BACKEND_PORT:-5254}`.
- `ASPNETCORE_ENVIRONMENT` comes from `.env`, default `Development`.
- Migrations are applied on startup.
- The `backend_keys` volume keeps the data-protection keys so sessions survive container recreation.
- `GET /health` checks the database.
- `init: true` makes startup failures (database unreachable, empty GitHub credentials) exit the container, so `restart: unless-stopped` retries it.
- Harmless startup log noise: the data-protection warnings, an Npgsql `libgssapi_krb5.so.2` probe, and one failed `__EFMigrationsHistory` probe on an empty database.

## Dev Seed Data

`DevDataSeeder` (`backend/Data/Seeding/`, constants in `DevSeedData`) creates the accounts `seed-admin` and `seed-ana`, `seed-beatriz`, `seed-carla`, `seed-diego`, `seed-eva` (`@seed.invalid`, cannot log in) and the content through the domain services, in one transaction. Content references only seeded accounts.

- Skipped when `seed-admin@seed.invalid` exists; skipped with a warning when any seed username or `@seed.invalid` email exists without it. Existing rows are never modified.
- Roadmaps: open, closed and nested (`Grafos` with two children).
- Videos: approved, pending, rejected (with a reason) and soft-deleted.
- Questions: internal, external, linked to videos and soft-deleted.
- Teams: `Os Recursivos` has a free slot, `Bit a Bit` is full.
- Study groups: `Grupo de Grafos` and a disbanded `Grupo Antigo`.
- Attempts with metrics consistent with them (tried attempts carry their last verdict), question and video reactions.
- Comments: threaded (depth 2) and one deleted with a reply.
- `seed-eva` is banned from uploading videos.
- Ids for Bruno come from the `Dev seed data created` log line, or later from `docker compose exec postgres_db psql -U epic -d epic_coders -c 'select "Id", "Title" from "Roadmaps"'` (same for `"Videos"`, `"Teams"`, `"StudyGroups"`, `"Accounts"`).
- Two instances seeding at once is safe: the second fails on the unique account index, rolls back, and sees `AlreadySeeded` after restart.
- Removing seed data is manual SQL.

## Teams

`TeamsController` → `TeamService`. Bodies use `TeamNameRequest` (`name`, max 64 characters); responses use `TeamResponse` (`id`, `name`, `creationDate`, `creatorId`, `managerId`, `members[]` of `id` / `username`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/teams` | `201` + `Location` | caller becomes creator, manager and first member; `409` if already in a team |
| `GET /api/teams` | `200` | active teams, ordered by id |
| `GET /api/teams/{id}` | `200` | `404` if missing or disbanded |
| `GET /api/teams/{id}/metrics` | `200` | `MetricResponse` of the team; `404` if missing or disbanded |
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
- Team metrics count attempts made while the user belonged to the team; they are not recomputed when members change.
- A disbanded team keeps its row, `Creator` and `Manager`; members' `TeamId` is cleared so they can join another team.

## Study Groups

`StudyGroupsController` → `StudyGroupService`. Bodies use `StudyGroupNameRequest` (`name`, max 64 characters); responses use `StudyGroupResponse` (`id`, `name`, `creatorId`, `managerId`, `members[]` of `id` / `username`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/study-groups` | `201` + `Location` | caller becomes creator, manager and first member; no per-user limit |
| `GET /api/study-groups` | `200` | active groups, ordered by id |
| `GET /api/study-groups/{id}` | `200` | `404` if missing or disbanded |
| `PUT /api/study-groups/{id}` | `200` | rename; manager only |
| `DELETE /api/study-groups/{id}` | `204` | soft disband (`DeletedWhen`); manager only |
| `POST /api/study-groups/{id}/members` | `200` | caller joins; `409` if already a member, `404` if disbanded |
| `DELETE /api/study-groups/{id}/members/me` | `204` | caller leaves; `409` if not a member or the manager |
| `PUT /api/study-groups/{id}/manager` | `200` | body `ManagerTransferRequest` (`userId`); manager only; `409` if the target is not a member or is the caller |

- Only `User` accounts create groups; an `Admin` caller gets `403`.
- Names are trimmed; blank names answer `400`.
- A disbanded group keeps its row and member links but answers `404` and is not listed.
- A user may belong to several groups, with no member cap.
- The manager cannot leave; transfer management or disband first.
- `Creator` never changes; only `Manager` moves.

## Questions

`QuestionsController` → `QuestionService`. Bodies use `QuestionRequest` (`title`, `isExternal`, `questionPath`, optional `solutionPath`; lengths limited by `QuestionLimits`, `400` when exceeded); `questionPath` and `solutionPath` follow the same rules: external → absolute `http`/`https` URL, internal → relative path with no scheme and no `..` segment (`400` otherwise); responses use `QuestionResponse` (`id`, `title`, `isExternal`, `questionPath`, `solutionPath`, `authorId`, `authorUsername`, `videoSolutionId`, `likes`, `dislikes`); reactions answer `ReactionResponse` (`likes`, `dislikes`, `liked`, `disliked`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/questions` | `201` + `Location` | users and admins; the caller becomes the author |
| `GET /api/questions` | `200` | any session; active questions, ordered by id; optional `kind` (`authored` = internal, `recommended` = external, `linked` = approved video solution; unknown `400`) and `authorId` filters, combinable |
| `GET /api/questions/{id}` | `200` | any session; `404` if missing or deleted |
| `PUT /api/questions/{id}` | `200` | author or admin (`403` otherwise); replaces all fields |
| `DELETE /api/questions/{id}` | `204` | author or admin (`403` otherwise); soft delete (`DeletedWhen`) |
| `POST /api/questions/{id}/like` | `200` | users only (`403` admin); toggle |
| `POST /api/questions/{id}/dislike` | `200` | users only (`403` admin); toggle |
| `POST /api/questions/{id}/attempts` | `200` | users only (`403` admin); body `{ "verdict" }`; answers `AttemptResponse` (`solved`, `tried`); unknown or missing verdict `400` |
| `GET /api/questions/{id}/metrics` | `200` | any session; `MetricResponse` of the question; `404` if missing or deleted |
| `PUT /api/questions/{id}/video` | `200` | author or admin; body `{ "videoId" }`; `null` unlinks; unknown, deleted or not visible to the caller video `404` |

- Writes need an active account (user or admin); update, link and delete need the author or an admin; a question without author is admin-only.
- Title and paths are trimmed; a blank title or path answers `400`; a blank `solutionPath` is stored as null.
- `videoSolutionId` is null when the linked video is soft-deleted or not `Approved`.
- Creating a question also creates its `Metric`.
- Like / dislike toggle: repeating a reaction removes it; choosing one removes the opposite (`Reactions.Toggle`).
- Verdicts: `Accepted`, `WrongAnswer`, `TimeLimit`, `MemoryLimit`, `RuntimeError`, `CompilationError`, `IdlenessLimitExceeded`, `SecurityViolation`.
- An attempt increments `N_Attempts` and the verdict counter on the caller's metrics, the question's metric and the caller's active team metrics (if any).
- Solved and tried are disjoint per user: `Accepted` marks solved and clears tried; any other verdict marks tried unless already solved and stores it as the tried row's `lastVerdict` (overwritten by each later non-accepted attempt).

## Videos

`VideosController` → `VideoService`. Bodies use `VideoCreateRequest` for `POST` (`url` max 2048, `title` max 200, `durationSeconds` 0-86400, `roadmapId`) and `VideoRequest` (same without `roadmapId`) for `PUT`, and `VideoRejectRequest` (`reason` max 500) for reject; responses use `VideoResponse` (`id`, `url`, `title`, `durationSeconds`, `likes`, `dislikes`, `authorId`, `authorUsername`, `roadmapId`, `position`, `status`, `rejectionReason`). `status` is `Pending`, `Approved` or `Rejected`.

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/videos` | `201` + `Location` | users (not video-banned, `403`) get `Pending`; admins get `Approved`; roadmap must be active (`404`); the caller becomes the author |
| `GET /api/videos` | `200` | any session; visible videos, ordered by id |
| `GET /api/videos/pending` | `200` `VideoResponse[]` | admin only; `Pending` videos, ordered by id |
| `GET /api/videos/{id}` | `200` | any session; `404` if missing, deleted or not visible |
| `PUT /api/videos/{id}` | `200` | author or admin (`403` otherwise); replaces url, title and duration |
| `DELETE /api/videos/{id}` | `204` | author or admin (`403` otherwise); soft delete (`DeletedWhen`) |
| `POST /api/videos/{id}/approve` | `200` | admin only; already `Approved` `409` |
| `POST /api/videos/{id}/reject` | `200` | admin only; body `{ "reason" }` (trimmed, blank `400`); already `Rejected` `409`; approved videos may be rejected |
| `PUT /api/videos/{id}/placement` | `200` | admin only; body `{ "roadmapId", "position" }`; moves or reorders, status unchanged; deleted roadmap or video `404` |
| `GET /api/videos/{id}/questions` | `200` `QuestionResponse[]` | any session; active questions linked to the video, ordered by id; `404` if the video is not visible |
| `POST /api/videos/{id}/like` | `200` `ReactionResponse` | users only (`403` admin); toggle |
| `POST /api/videos/{id}/dislike` | `200` `ReactionResponse` | users only (`403` admin); toggle |

- `authorUsername` is the author account's username (users and admins, deactivated authors included), `null` when `authorId` is `null`; read from the eager-loaded `Author`. Questions and roadmap `videos` follow the same rule.
- A video is always inside a roadmap: `roadmapId` is required on create and placement never detaches.
- Visibility: `Approved` videos are visible to every session; `Pending` and `Rejected` only to their author and admins (`404` for others, also on comments, questions and reactions) and hidden from every list. Visibility is checked before ownership.
- A user's edit resets the video to `Pending`; an admin's edit keeps the status.
- `rejectionReason` is set only while `Rejected`: approve and a user's edit clear it; an admin's edit and placement keep it; no history of past reasons.
- New videos append to their roadmap (`position` = max + 1, `0` when empty); positions are sort keys, ties broken by id.
- Title and url are trimmed; a blank title answers `400`; `url` must be an absolute `http` / `https` URL.
- Like / dislike toggle works as for questions (`Reactions.Toggle`).
- Soft delete keeps linked questions, the roadmap link and comments; the question's `videoSolutionId` becomes null, and also while the linked video is not `Approved`.

## Roadmaps

`RoadmapsController` → `RoadmapService`. Bodies use `RoadmapRequest` (`title` max 200, `isOpenAccess`, `position` >= 0, optional `parentId`); responses use `RoadmapResponse` (`id`, `title`, `isOpenAccess`, `position`, `parentId`, `children` of `id`, `title`, `isOpenAccess`, `position`, `videos` of `id`, `title`, `url`, `durationSeconds`, `position`, `status`, `authorId`, `authorUsername`, `rejectionReason`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `POST /api/roadmaps` | `201` + `Location` | admin only |
| `GET /api/roadmaps` | `200` | anonymous allowed; active root roadmaps, ordered by `position` then id |
| `GET /api/roadmaps/{id}` | `200` | anonymous allowed (open roadmaps only); `404` if missing or deleted; `parentId` is `null` for anonymous callers when the parent is closed or deleted |
| `PUT /api/roadmaps/{id}` | `200` | admin only; replaces all fields |
| `DELETE /api/roadmaps/{id}` | `204` | admin only; soft delete (`DeletedWhen`); active children or videos `409` |

- Writes are admin-only (`AuthorizationExtensions.AdminPolicy`); videos enter and move through `POST /api/videos` and `PUT /api/videos/{id}/placement`.
- The title is trimmed; a blank title answers `400`.
- Tree: `parentId` must be an active roadmap (`404`); an update whose parent is the roadmap itself or a descendant answers `409`; deleted children are hidden from `children`.
- Order: roots, `children` and `videos` are sorted by `position` then id; positions are sort keys (duplicates allowed, no renumbering).
- Open access: anonymous callers see only `isOpenAccess` roadmaps (closed → `404`, filtered from the list and from `children`); any session sees everything.
- `videos` lists only videos visible to the caller (pending and rejected ones only for their author and admins; anonymous callers see approved ones).
- Deleting a roadmap that still has non-deleted videos answers `409`: move or delete them first.

## Comments

`CommentsController` → `CommentService`. Bodies use `CommentTextRequest` (`text` max 2000); responses use `CommentResponse` (`id`, `authorId`, `authorUsername`, `text`, `date`, `isDeleted`, `replies`).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `GET /api/videos/{videoId}/comments` | `200` | any session; top-level comments ordered by date, each with its replies; `404` if the video is missing, deleted or not visible |
| `POST /api/videos/{videoId}/comments` | `201` + `Location` | users and admins; `404` if the video is missing, deleted or not visible |
| `GET /api/comments/{id}` | `200` | any session; `404` if missing or its video is deleted or not visible; deleted comments are returned |
| `POST /api/comments/{id}/replies` | `201` + `Location` | users and admins; `404` as for `GET`; deleted parent `409` |
| `DELETE /api/comments/{id}` | `204` | author or admin (`403` otherwise); already deleted `409`; soft delete (`DeletedWhen`) |

- The text is trimmed; a blank text answers `400`.
- A reply joins the parent's video and nests under it, to any depth.
- A deleted comment keeps its row and replies; its `text` is `[comentário removido]` and `isDeleted` is `true`.

## Profiles & Metrics

`UsersController` → `UserProfileService`, `UserModerationService`. Responses use `UserProfileResponse` (`id`, `username`, `creationDate`, `teamId`, `isBannedFromVideos`, `metrics`, `solved`, `tried`; no email) with `MetricResponse` (`attempts`, `accepted`, `wrongAnswer`, `timeLimit`, `memoryLimit`, `runtimeError`, `compilationError`, `idlenessLimitExceeded`, `securityViolation`); the banned list uses `VideoBannedUserResponse` (`id`, `username`, `bannedWhen`; no email).

| Endpoint | Success | Rules |
| --- | --- | --- |
| `GET /api/users/me` | `200` | any session; the caller's profile; an admin session gets `404` (admins have no user profile) |
| `GET /api/users/video-bans` | `200` | admin only; active video-banned users, most recent ban first (id tie-break) |
| `GET /api/users/{id}` | `200` | any session; `404` if missing, deactivated or an admin account |
| `PUT /api/users/{id}/video-ban` | `204` | admin only; idempotent (keeps the first `VideoBannedWhen`); `404` if missing, deactivated or an admin account |
| `DELETE /api/users/{id}/video-ban` | `204` | admin only; idempotent; same `404` rules |

- `solved` lists active questions (`id`, `title`) and `tried` lists them with `lastVerdict` (null for rows recorded before it was stored), both ordered by id; deleted questions are hidden.
- A video ban applies to users only and blocks only video creation (`403`); the user keeps editing or deleting their videos, commenting, reacting, attempting, creating questions and joining groups.

## Concurrency

- Known limit (phase 4): simultaneous attempts can lose a metric increment, and simultaneous likes or study-group joins that hit a duplicate join-table key answer `409` (retry); the team member-cap race remains.

## Schema Conventions

Configurations live in `backend/Data/Configurations/`, one per entity, applied by `AppDbContext` via `ApplyConfigurationsFromAssembly`. Every relationship is declared exactly once with a named shadow FK (`<Navigation>Id`); nothing relies on EF conventions.

- TPH: `Account` maps to `Accounts`; discriminator column `AccountType` with values `user` (`User`) and `admin` (`Admin`).
- Delete behavior: `Restrict` on every FK. Join tables hold plain links (no soft-delete columns) except `QuestionTried`, which also stores `LastVerdict` (nullable integer); rows are removed only by unliking/unjoining, or an `Accepted` attempt (drops the `QuestionTried` row).
- Ownership and moderation columns: `Videos.AuthorId` and `Questions.AuthorId` are nullable FKs to `Accounts`, and `Comments.AuthorId` (required) targets `Accounts` too (users and admins); `Videos.Status` is an integer (`0` Pending, `1` Approved, `2` Rejected); `Videos.RejectionReason` is nullable `text`; `Videos.Position` and `Roadmaps.Position` are integer sort keys; `Accounts.VideoBannedWhen` is a nullable timestamp (users only).
- Unique indexes: `Accounts.Username`, `Accounts.Email`.
- `SessionTickets`: PK `Key` (GUID string), `Value` (`bytea`, serialized ticket), `IssuedUtc`, `ExpiresUtc` (indexed); no FK to `Accounts`.
- One-to-one `Metric` owners use unique shadow FKs: `Metrics.UserId`, `Metrics.TeamId`, `Metrics.QuestionId`.
- Strings: every string column is `text`; `HasMaxLength` is declared only in `Accounts`, where the limit comes from outside the system. Limits on free text (`Team.Name`, titles, `Comment.Text`, rejection reasons, paths, URLs) belong to request validation.

| Column | Length | Reason |
| --- | --- | --- |
| `Accounts.AccountType` | 8 | TPH discriminator |
| `Accounts.Username` | 39 | GitHub username limit |
| `Accounts.Email` | 254 | RFC 5321 address limit |

Join tables (composite PK; `QuestionTried` is the explicit `QuestionTried` entity):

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
