# Test Guidelines

## Rules

- Manual endpoint checks live in the Bruno collection under `bruno/`; automated tests never call real external services (GitHub).

## xUnit

Tests live in `backend/tests/EpicCoders.Tests`; no database or GitHub credentials are needed. `AuthTestFactory` holds the fake-GitHub setup, `CompleteLoginAsync` and the admin login; `TestAccounts` and `TestContent` seed accounts and content.

- Auth: `AuthService` provisioning (EF InMemory), `GitHubUserClient` (fake HTTP handler), the `login` challenge, the `callback` round-trip (provisioning, session cookie, `Role` claim `user` / `admin`, `502` on failure), `me` / `logout` (`401` without cookie, `204` and revoked session even on cookie replay), admin-email provisioning (new listed email, promotion eligibility, `InMemoryAccountTypeConverter` fake) and `AdminOptionsTests` (list parsing, startup validation).
- Postgres (`PostgresAccountTypeConverterTests`, `[PostgresFact]`): skipped unless `EPIC_CODERS_TEST_POSTGRES` is set; each test uses a throwaway `epic_coders_test_<guid>` database. Run with `EPIC_CODERS_TEST_POSTGRES='Host=localhost;Port=5432;Username=<POSTGRES_USER>;Password=<POSTGRES_PASSWORD>' dotnet test tests/EpicCoders.Tests --filter PostgresAccountTypeConverterTests`. `PostgresDevDataSeederTests` follows the same pattern (pre-existing rows untouched, counts, idempotent second run, collision).
- Dev seed data: `DevDataSeederTests` (InMemory: accounts, idempotency, collisions, roadmaps, videos, questions, teams, study groups, metrics, reactions, comments, video ban) and `DevDataStartupTests` (flag on in Development seeds, flag on in Production fails startup, flag off seeds nothing).
- Protected routes: a test-only `ProbeController` checks the fallback policy, the `Admin` policy (`401` / `403` / `200`) and that a session of a deactivated account answers `401`.
- Errors (`ErrorHandlingTests`): domain exception mapping, generic `500` without the exception message, database conflict `409`, problem bodies on `401` / `403` / unknown route.
- API documentation (`ApiDocumentationTests`): anonymous document and UI in Development, `404` outside it with a session, `401` without one.
- Health (`HealthCheckTests`): anonymous `GET /health` answers `200 Healthy`.
- Teams (`TeamServiceTests`, `TeamsEndpointsTests`): creator = manager = first member, one team per user, admin refused, manager-only rename / disband / transfer, 3-member cap, leave, soft disband, metrics view.
- Study groups (`StudyGroupServiceTests`, `StudyGroupsEndpointsTests`): same rules as teams without a group limit; members kept after disband.
- Questions (`QuestionServiceTests`, `QuestionsEndpointsTests`): like / dislike toggle, attempts updating user / question / team metrics, solved / tried transitions, trimming, blank title, external / internal question and solution path rules, soft delete, author / admin ownership, configurable limits, `kind` / `authorId` list filters.
- Videos (`VideoServiceTests`, `VideosEndpointsTests`): trimming, blank title, `http` / `https` URL, duration bounds, soft delete, reactions, attached questions, upload (pending for users, approved for admins, banned `403`, appended position), visibility of pending / rejected videos, author / admin writes, status reset on user edit, approve / reject (`409`), placement.
- Roadmaps (`RoadmapServiceTests`, `RoadmapsEndpointsTests`): trimming, tree nesting, roots-only list, cycle and delete-parent `409`, anonymous access limited to open roadmaps (including hidden `parentId`), `position` ordering, pending videos hidden from other viewers, delete with videos `409`.
- Comments (`CommentServiceTests`, `CommentsEndpointsTests`) and users (`UserProfileServiceTests`, `UsersEndpointsTests`): service invariants and HTTP mapping; admins comment and delete any comment; comments on hidden videos `404`.
- Moderation (`UserModerationServiceTests`, `UsersEndpointsTests`): video-ban idempotence, `404` for admin / deactivated / missing, a ban blocking only video creation, `isBannedFromVideos` on the profile.
- Endpoint tests share the HTTP checks: anonymous `401`, non-admin `403` on admin-only routes, admin round-trip with `Location`, `400`, `404`, `409`, soft-deleted items absent from lists.

```bash
cd backend
dotnet test tests/EpicCoders.Tests
```

## Bruno

The `Local` environment targets `http://localhost:5254` (the backend `http` profile or the compose container, same behavior); `GitHub:ClientId` must be set beforehand (user-secrets for `dotnet run`, `.env` for the container).

```bash
npm install -g @usebruno/cli
cd bruno
bru run auth --env Local
```

Each folder has a `bru run <folder> --env Local` run; secret vars come from `Local.bru` or the session cookies (see `bruno/auth/callback.md`). Requests branch on their precondition: the expected status changes (`401` / `404` / `400`) while a cookie or id var is empty.

- `auth/`: `login` asserts the redirect to `github.com/login/oauth/authorize`; `me` and `logout` send `sessionCookie` and expect `200` / `204`, otherwise `401`.
- `health/`: `health` asserts `200` and `Healthy`.
- `openapi/`: `document` asserts `200` and the `openapi` version.
- `teams/`: `create` → `metrics` → `get` → `rename` → `transfer-manager` → `disband` → `list` on `teamId`, then `join` → `leave` on `otherTeamId`; `transfer-manager` needs `newManagerId` set to the id of a member.
- `study-groups/`: same flow on `studyGroupId` and `otherStudyGroupId`; reuses `newManagerId`.
- `questions/`: `create` → `get` → `list` → `list-recommended` → `update` → `like` → `dislike` → `attempt` → `metrics` → `link-video` → `delete` on `questionId`; all send `sessionCookie` (the author; an admin may also write); `link-video` expects `400` while `linkVideoId` is empty.
- `videos/`: `create` → `get` → `list` → `pending` → `approve` → `placement` → `update` → `reject` → `like` → `dislike` → `questions` → `delete` on `videoId`; `create`, `update` and `delete` send `sessionCookie` (the author), `pending`, `approve`, `placement` and `reject` send `adminSessionCookie`; `create` and `placement` use `videoRoadmapId` (an active roadmap id) and expect `400` while empty.
- `roadmaps/`: `create` → `create-child` → `get` → `get-anonymous` (no cookie, `200`, or `401` when `create` was skipped) → `list` → `update` → `delete-child` → `delete` on `roadmapId` and `childRoadmapId`; requests send and assert `position`.
- `comments/`: `create` → `get` → `list` → `reply` → `delete` on `commentId`, under `commentVideoId` (an approved video or the caller's own); expects `404` while that var is empty.
- Seed log line: `videoRoadmapId`, `commentVideoId`, `linkVideoId`, `otherTeamId`, `otherStudyGroupId`, `banUserId` and `profileUserId` can be filled from the `Dev seed data created` log line (see `docs/backend_guidelines.md`).
- `users/`: `me` → `get` on `profileUserId` (set by `me`, or in `Local.bru` to view another user); `ban-videos` / `unban-videos` (admin) on `banUserId`, `404` while empty.
