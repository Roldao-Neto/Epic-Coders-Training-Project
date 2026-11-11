# Test Guidelines

## Rules

- Manual endpoint checks live in the Bruno collection under `bruno/`; automated tests never call real external services (GitHub).

## Release Gate

`scripts/release-gate.sh [--bruno]` stops at the first failing stage and needs Docker:

1. `postgres_db` up and healthy.
2. Build of the backend and the test project, warnings as errors.
3. Full suite with the Postgres tests (`EPIC_CODERS_TEST_POSTGRES` built from `.env` unless already set).
4. No leftover `epic_coders_test_*` databases.
5. `--bruno` only: whole Bruno collection against `BACKEND_URL` (default `http://localhost:${BACKEND_PORT:-5254}`), which must already be running (the gate only waits for `/health`) and needs `npx` (Node.js). Anonymous unless `BRUNO_SESSION_COOKIE` / `BRUNO_ADMIN_SESSION_COOKIE` are set; with cookies the session flows write to the dev database.

## xUnit

Tests live in `backend/tests/EpicCoders.Tests`; no database or GitHub credentials are needed. `AuthTestFactory` holds the fake-GitHub setup, `CompleteLoginAsync` and the admin login; `TestAccounts` and `TestContent` seed accounts and content.

- Auth: `AuthService` provisioning (EF InMemory), `GitHubUserClient` (fake HTTP handler), the `login` challenge, the `callback` round-trip (provisioning, session cookie, `Role` claim `user` / `admin`, callback failures as `ProblemDetails`: `502` with a generic detail, deactivated account `403`), `me` / `logout` (`401` without cookie, `204` and revoked session even on cookie replay), admin-email provisioning (new listed email, promotion eligibility, `InMemoryAccountTypeConverter` fake) `AdminOptionsTests` (list parsing, startup validation), post-login redirect (`PostLoginRedirectTests`; configured / `returnUrl` / failure redirects and the Vite-proxy `redirect_uri` in `AuthCallbackTests`) and `FrontendOptionsTests` (startup validation).
- Postgres (`PostgresAccountTypeConverterTests`, `[PostgresFact]`): skipped unless `EPIC_CODERS_TEST_POSTGRES` is set; each test uses a throwaway `epic_coders_test_<guid>` database. Run with `EPIC_CODERS_TEST_POSTGRES='Host=localhost;Port=5432;Username=<POSTGRES_USER>;Password=<POSTGRES_PASSWORD>' dotnet test tests/EpicCoders.Tests --filter PostgresAccountTypeConverterTests`. `PostgresDevDataSeederTests` follows the same pattern (pre-existing rows untouched, counts, idempotent second run, collision).
- Dev seed data: `DevDataSeederTests` (InMemory: accounts, idempotency, collisions, roadmaps, videos, questions, teams, study groups, metrics, reactions, comments, video ban) and `DevDataStartupTests` (flag on in Development seeds, flag on in Production fails startup, flag off seeds nothing).
- Protected routes: a test-only `ProbeController` checks the fallback policy, the `Admin` policy (`401` / `403` / `200`) and that a session of a deactivated account answers `401`.
- Errors (`ErrorHandlingTests`): domain exception mapping, generic `500` without the exception message, database conflict `409`, an unmapped domain exception answering `500` without a leak, problem bodies on `401` / `403` / unknown route / `405`.
- API documentation (`ApiDocumentationTests`): anonymous document and UI in Development, `404` outside it with a session, `401` without one (both tested).
- Route table (`EndpointAuthorizationTests`): every controller endpoint of the app answers `401` anonymously unless it is `[AllowAnonymous]`, every admin-policy endpoint answers `403` to a user, and the anonymous set is exactly `auth/login` and the two roadmap reads.
- Health (`HealthCheckTests`): anonymous `GET /health` answers `200 Healthy`.
- Teams (`TeamServiceTests`, `TeamsEndpointsTests`): creator = manager = first member, one team per user, admin refused, manager-only rename / disband / transfer, 3-member cap, leave, soft disband, metrics view; HTTP: admin `403` on create / join, join `404` (unknown or disbanded) / `409` (already in a team).
- Study groups (`StudyGroupServiceTests`, `StudyGroupsEndpointsTests`): same rules as teams without a group limit; members kept after disband; HTTP: admin `403`, join `404`.
- Questions (`QuestionServiceTests`, `QuestionsEndpointsTests`): like / dislike toggle, attempts updating user / question / team metrics, solved / tried transitions (last verdict stored and overwritten), trimming, blank title, external / internal question and solution path rules, soft delete, author / admin ownership, configurable limits, `kind` / `authorId` list filters, `authorUsername` (user / admin / deactivated / null author).
- Videos (`VideoServiceTests`, `VideosEndpointsTests`): trimming, blank title, `http` / `https` URL, duration bounds, soft delete, reactions, attached questions, upload (pending for users, approved for admins, banned `403`, appended position), visibility of pending / rejected videos, author / admin writes, status reset on user edit, approve / reject (`409`, required reason `400`, reason cleared on approve and user edit), placement, `authorUsername` (user / admin / deactivated / null author).
- Roadmaps (`RoadmapServiceTests`, `RoadmapsEndpointsTests`): trimming, tree nesting, roots-only list, cycle and delete-parent `409`, anonymous access limited to open roadmaps (including hidden `parentId`), `position` ordering, pending videos hidden from other viewers, delete with videos `409`, `authorUsername` (user / admin / deactivated / null author).
- Comments (`CommentServiceTests`, `CommentsEndpointsTests`) and users (`UserProfileServiceTests`, `UsersEndpointsTests`): service invariants and HTTP mapping, `tried[].lastVerdict`; admins comment and delete any comment; comments on hidden videos `404`.
- Moderation (`UserModerationServiceTests`, `UsersEndpointsTests`): video-ban idempotence, `404` for admin / deactivated / missing, a ban blocking only video creation, `isBannedFromVideos` on the profile, banned list (deactivated / unbanned excluded, ordering, no email).
- Endpoint tests share the HTTP checks: anonymous `401`, non-admin `403` on admin-only routes, admin round-trip with `Location`, `400`, `404`, `409`, soft-deleted items absent from lists.

```bash
cd backend
dotnet test tests/EpicCoders.Tests
```

## Bruno

The `Local` environment targets `http://localhost:5254` (the backend `http` profile or the compose container, same behavior); `GitHub:ClientId` must be set beforehand (user-secrets for `dotnet run`, `.env` for the container).

```bash
cd bruno
npx --yes @usebruno/cli@4.3.0 run --env Local          # whole collection (recurses into folders)
npx --yes @usebruno/cli@4.3.0 run auth --env Local     # one folder
```

The pinned CLI is `@usebruno/cli@4.3.0` (`bru` from a global install works the same). Without cookies the whole collection is a green smoke test (every request takes its no-session branch). Each folder has its own run; secret vars come from `Local.bru` or the session cookies (see `bruno/auth/callback.md`). Requests branch on their precondition: the expected status changes (`401` / `404` / `400`) while a cookie or id var is empty.

- `auth/`: `login` asserts the redirect to `github.com/login/oauth/authorize`; `me` and `logout` send `sessionCookie` and expect `200` / `204`, otherwise `401`.
- `health/`: `health` asserts `200` and `Healthy`.
- `openapi/`: `document` asserts `200` and the `openapi` version.
- `teams/`: `create` → `metrics` → `get` → `rename` → `transfer-manager` → `disband` → `list` on `teamId`, then `join` → `leave` on `otherTeamId`; `transfer-manager` needs `newManagerId` set to the id of a member.
- `study-groups/`: same flow on `studyGroupId` and `otherStudyGroupId`; reuses `newManagerId`.
- `questions/`: `create` → `get` → `list` → `list-recommended` → `update` → `like` → `dislike` → `attempt` → `metrics` → `link-video` → `delete` on `questionId`; all send `sessionCookie` (the author; an admin may also write); `link-video` expects `400` while `linkVideoId` is empty.
- `videos/`: `create` → `get` → `list` → `pending` → `approve` → `placement` → `update` → `reject` → `like` → `dislike` → `questions` → `delete` on `videoId`; `create`, `update` and `delete` send `sessionCookie` (the author), `pending`, `approve`, `placement` and `reject` send `adminSessionCookie`; `reject` sends a JSON reason; `create` and `placement` use `videoRoadmapId` (an active roadmap id) and expect `400` while empty.
- `roadmaps/`: `create` → `create-child` → `get` → `get-anonymous` (no cookie, `200`, or `401` when `create` was skipped) → `list` → `update` → `delete-child` → `delete` on `roadmapId` and `childRoadmapId`; requests send and assert `position`.
- `comments/`: `create` → `get` → `list` → `reply` → `delete` on `commentId`, under `commentVideoId` (an approved video or the caller's own); expects `404` while that var is empty.
- Seed log line: `videoRoadmapId`, `commentVideoId`, `linkVideoId`, `otherTeamId`, `otherStudyGroupId`, `banUserId` and `profileUserId` can be filled from the `Dev seed data created` log line (see `docs/backend_guidelines.md`).
- `users/`: `me` → `get` on `profileUserId` (set by `me`, or in `Local.bru` to view another user); `ban-videos` / `video-bans` / `unban-videos` (admin); `ban-videos` and `unban-videos` use `banUserId`, `404` while empty.

## Frontend

Tests never reach the backend or GitHub. From `frontend/`:

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e                     # starts the Vite dev server; first time: npx playwright install chromium
```

Vitest + Testing Library (jsdom), tests next to their source. `src/test/fetchMock.ts` stubs `fetch` with a `METHOD /path` route table (an unmocked request fails the test); a route may be an array of responses answered in order, the last one repeating, for refetch-after-mutation tests (`test/fetchMock.test.ts`); `src/test/renderWithProviders.tsx` renders under a fresh `QueryClient` (no retries), `ToasterProvider` and a `MemoryRouter`; `src/test/toasts.ts` (`findToast(title)`) returns the `.ec-toast` card. Container queries do not run in jsdom: responsive visibility is asserted in Playwright only.

- API (`api/http.test.ts`, `api/auth.test.ts`, `api/teams.test.ts`, `api/studyGroups.test.ts`, `api/users.test.ts`): JSON, method, path and body, `204`, problem body → `ApiError.detail`, `409` detail, non-JSON error, `loginUrl` with / without / unsafe `returnUrl`.
- Session (`auth/session.test.tsx`): user, admin, `401` → anonymous, `500` as error, logout clears the session (also on `401`).
- Guards (`auth/RequireSession.test.tsx`, `App.test.tsx`): loading, error with retry, anonymous redirect to `/?returnUrl=` keeping path and search, visitor on `/trilhas`, `403` for admin on `/perfil` and user on `/moderacao`, `404` route, signed-in user redirected from `/`.
- Login (`pages/LoginPage.test.tsx`): one `h1`, button `href` with safe / unsafe `returnUrl`, `loginError` alerts, redirect targets, visitor link.
- Shell (`components/AppShell.test.tsx`, `components/NavDrawer.test.tsx`): items per role, `aria-current`, admin badge, visitor login links, initials, logout; drawer open, `Esc` with focus return, close button, scrim, close on navigation.
- Shell topbar (`AppShell.test.tsx`): a page calling `useTopbar` shows "Voltar" and its title; leaving restores the logo.
- States (`PageState`, `ApiErrorState`, `LoadingList`, `Icon` tests): eyebrow, heading, action target, `detail`, retry, `aria-busy`, `aria-hidden`, size class.
- Feedback and dialogs (`Toaster`, `Modal`, `NameDialog`, `TransferManagerDialog`, `DisbandDialog` tests): toast tone and Radix announce politeness (no `role` on the card), API detail, close, success auto-dismiss (fake timers), error persists; dialog name, `Esc` with focus return, cancel, pending, inline error, danger class; validation and `aria-invalid`, trimmed payload, max 64, manager excluded from transfer, disband enabled only on the exact name.
- Verdicts and members (`Verdict`, `VerdictChart`, `MetricKpis`, `members`, `MemberSlots`, `MemberList`, `MemberBadges`, `format`, `Tabs` tests): verdict order, zero rows, percentages and widths, zero attempts, row labels; manager first, free slots, limit, initials, badges, date format; tab arrow keys, `aria-selected`, counts.
- Pages (`TeamsPage`, `TeamDetailPage`, `StudyGroupsPage`, `StudyGroupDetailPage` tests): one `h1`, actions per role (manager, member, outsider, admin, full team), join / create / rename / transfer / leave / disband requests, toasts and navigation, cache effects (rename does not refetch detail or metrics, disband drops the detail cache, a join `409` refetches the list), info alert, metrics and solved counts with a `404` member, tab filters, empty, error and `404`.

Playwright mocks the API with `page.route`:

- `e2e/login.spec.ts` (`/api/auth/me`, `/api/auth/logout`): visitor login page and GitHub link, `loginError` alert, keyboard focus on the login button, user sidebar and logout at 1440 px, admin nav and badge, bottomnav and drawer at 390 px.
- `e2e/teams.spec.ts` (stateful handlers for `/api/teams*`, `/api/study-groups*`, `/api/users/*`; an `afterEach` guard fails the test on any unmatched request): at 1440 px joining a team (badge + toast), manager KPIs and 8 chart rows, disband disabled until the name is typed, `Esc` with focus return, disband lands on `/times` with a toast, member sees only "Sair", "Meus grupos" tab via arrow keys filters cards; at 390 px the detail topbar shows "Voltar" and the title and an open dialog is in view.
