# Frontend Guidelines

## Context

SPA in `frontend/` for the backend in `backend/`: GitHub login, roadmaps (nested tracks) with video lessons, question bank (internal and external), self-reported attempts with verdicts, teams (max 3), study groups, comments on videos, profiles and metrics, and admin moderation (video approval, placement, video bans). The MVP scope is `ROADMAP.md` `## 6. Frontend`; the API contract is `docs/backend_guidelines.md` and `/openapi/v1.json`.

Out of scope until the backend supports it: live contests, real-time scoreboards, online judge, code editor, rankings.

## Visual Source of Truth

`design/` (repo root) holds the Claude Design export; the prompt that generated it is `docs/design_prompt.md`. Reproduce layout, tokens, components and states. When `design/` conflicts with this file, `design/` wins on visuals and this file wins on behavior and the API contract.

- Read `design/README.md` (tone, colors, typography, layout), `design/telas.md` (screen map) and `design/acessibilidade.md` first; each screen and component has an `.html` reference and an `.md` with its rules.
- Copy `design/tokens/tokens.css` and `design/css/ec.css` into `frontend/src/styles/` unchanged and import them in that order; `design/` stays reference only. `design/README.md` mentions `components/bundle.css`: that file is `css/ec.css`.
- Components reuse the `ec-*` classes and markup from the references; Tailwind is only for layout glue, reading the token variables.
- Fonts: Figtree and JetBrains Mono from Google Fonts. App root: `ec-root` + `ec-frame` (the layout uses a container query on `.ec-frame`); theme via `data-theme` on `<html>`, system default otherwise.
- "Entrar com GitHub" uses the official Octicon `mark-github`, not the design's placeholder branch icon.

### Design vs API

Missing endpoints and fields: `docs/api_gaps.md`.

| Design | Implementation |
| --- | --- |
| Rejecting a video requires a reason, shown to the author | Reject dialog with a required reason (max 500); the author sees `rejectionReason` on `Rejected` videos (video and roadmap detail) |
| Moderation lists banned users with "Desbanir" | `GET /api/users/video-bans` (admin) lists them; "Desbanir" calls `DELETE /api/users/{id}/video-ban` |
| Question list shows "Tentada" + last verdict | Join `GET /api/users/me` `solved` / `tried` by question id with `GET /api/questions`; "Tentada" shows `tried[].lastVerdict` (null → "Tentada" alone) |
| Combinable question filter chips | One `GET /api/questions`, filtered client-side by `isExternal` and `videoSolutionId` |
| Visitor nav sends Times, Grupos and Perfil to login | Questões too (every question endpoint needs a session) |
| Reorder roadmaps with "Salvar ordem" | One `PUT /api/roadmaps/{id}` per changed roadmap (it replaces all fields); videos via `PUT /api/videos/{id}/placement` |
| Members shown by full name | The API exposes only `username`: cards and lists show it, initials from it |
| Team detail shows each member's solved count | One `GET /api/users/{id}` per member (`solved.length`), meta omitted when it fails (`404` for deactivated members) |
| Manager sees "Sair" | Backend rejects a manager leaving (`409`): "Sair" only for other members; the manager gets Renomear, Transferir gerência (disabled with a reason when alone) and Dissolver |
| TelaTimes shows "Entrar" on other teams | Hidden on other teams while the user already has a team (backend answers `409`) |
| Group card lists members | First 4 members, manager first |
| Group detail | Team detail layout without metrics or per-member requests; dissolving also asks for the typed name |
| Create / join / leave actions | Hidden for admins (backend `403`); "Criar time" disabled with the info alert while the user has a team |
| Like / dislike buttons show the user's current reaction | GETs carry no `liked` / `disliked`: `aria-pressed` starts `false` and follows the `Reaction` returned by a toggle |
| "Suas tentativas: WA TLE WA" history | No attempt history endpoint: the attempt card shows only the current status (solved / last verdict) |
| Roadmap cards and detail have a description lead | No description field: roots get no lead, children "Subtrilha de <pai>." |
| Subtrilha rows and cards show "n vídeos · total" | List cards show subtrilha names only; the detail fetches one `GET /api/roadmaps/{id}` per child; totals count the roadmap's own videos |
| Question origin ("Codeforces") | Derived from the `questionPath` host; internal questions show "Autoral" |
| Internal statement / solution links | Shown as mono text, not links: nothing serves internal files |
| Question form "Somente administradores", no "Nova questão" for students | Backend lets any account create: "Nova questão" for every signed-in account, Editar / Remover for author or admin |
| Statement and solution paths | Statement required, solution optional (backend); external → absolute `http(s)`, internal → relative path without `..` |
| Moderation tabs: vídeos, comentários, questões, usuários | Only "Vídeos pendentes" and "Usuários" (no comment or question feed); comments and questions are removed in place by admins |
| Pending card shows "há 2 h" | No upload date in the API: omitted |
| Banned users show full name and "n vídeos rejeitados" | Only `@username` and "desde <bannedWhen>" |
| Visitors open videos from open roadmaps | Every video endpoint needs a session: `/videos/:id` is signed-in only and visitors' video rows go to login with `returnUrl` |
| Upload video (user flow only) | Admins also upload from the roadmap detail and the video is approved at once (no approval alert); upload URLs are YouTube-only (frontend rule, the backend takes any `http(s)`) |
| Profile name and handle | Own profile: `githubName ?? username` + `@username`; other profiles: `username` only (no `githubName` in `GET /api/users/{id}`) |
| Profile KPIs | Tentativas = `metrics.attempts`, Resolvidas = `solved.length`, Só tentadas = `tried.length` (`metrics.accepted` counts repeated ACs) |
| Profile list meta "Codeforces · 1365D · 05/11/2026", "4 tentativas" | Origin only ("Autoral" or the URL host); trailing AC, last verdict or "Tentada" |
| Profile lists | Desktop: two sections; mobile: tabs (as in TelaPerfil) |
| "Proibido de enviar vídeos" badge | Shown to the owner and to admins only, not to other users |
| "Time: <nome>" badge | Link to the team detail; omitted while loading or on error |
| Other users' profiles | `/perfil/:id`, linked from team / group member rows (rows become links) and the Moderação banned list; video, question and comment authors are not linked (the author may be an admin, whose profile is `404`) |
| Admin roadmap view | Shows only approved videos (pending / rejected live in Moderação); subtrilhas keep `position` order, only roots and videos are reorderable; drag also has "Mover para cima/baixo" buttons |

## Stack

Installed: React + TypeScript (`strict`), Vite, oxlint, Tailwind CSS v4 (`@tailwindcss/vite`), React Router, TanStack Query, Radix Dialog, Toast and Tabs, React Hook Form + Zod (`@hookform/resolvers`), Vitest + Testing Library, Playwright. Install the rest in the first step that uses it.

- Design CSS (`tokens.css`, `ec.css`) for components, Tailwind only for layout, light and dark themes
- Radix UI primitives (unstyled) for dialogs, tabs, toasts and menus, styled with `ec-*` classes; no shadcn/ui, its styles would compete with `ec.css`
- React Hook Form + Zod (forms); verdict metrics use the design's CSS chart (`ec-chart`), no Recharts

## Structure

Routes (pt-BR, keep the paths stable). Every page but `LoginPage` is `React.lazy` loaded under one `Suspense` (`LoadingList`) inside `AppRoutes`:

| Route | Page | Access |
| --- | --- | --- |
| `/` | `LoginPage`; a signed-in account is redirected to the safe `returnUrl` or `/trilhas` | Anyone |
| `/trilhas`, `/trilhas/:id` | `RoadmapsPage`, `RoadmapDetailPage` (admins get the editing variants); a visitor's `404` on a detail asks to sign in (the roadmap may be restricted) | Anyone, visitors included |
| `/trilhas/enviar` | `VideoUploadPage` (`?trilha=<id>` preselects the roadmap; static segment, wins over `/trilhas/:id`) | Signed-in |
| `/videos/:id`, `/videos/:id/editar` | `VideoPage`, `VideoEditPage` (author or admin) | Signed-in |
| `/questoes`, `/questoes/nova`, `/questoes/:id`, `/questoes/:id/editar` | `QuestionsPage`, `QuestionFormPage` (create / edit, author or admin), `QuestionDetailPage` | Signed-in |
| `/times`, `/times/:id`, `/grupos`, `/grupos/:id` | `TeamsPage`, `TeamDetailPage`, `StudyGroupsPage`, `StudyGroupDetailPage` | Signed-in |
| `/perfil` | `MyProfilePage` | `user` only |
| `/perfil/:id` | `UserProfilePage`; the own id redirects to `/perfil` | Signed-in |
| `/moderacao` | `ModerationPage` | `admin` only |
| `*` | Not found state | Anyone |

- `src/App.tsx`: providers and `AppRoutes` (exported for tests).
- `src/api/`: `http.ts` (`apiFetch`, `ApiError` with `status` / `title` / `detail` from the problem body), `auth.ts` (`getMe`, `logout`, `loginUrl` accepting only safe relative `returnUrl`s: same rule as the backend `PostLoginRedirect`), `teams.ts` (`teamMaxMembers`, list / get / metrics / create / rename / disband / transfer / join / leave), `studyGroups.ts` (same without metrics), `users.ts` (`getUser`, `getMyProfile`, video bans list / ban / unban), `roadmaps.ts` (list / get / create / update (replaces every field) / delete), `videos.ts` (list / get / linked questions / like / dislike / create / update / delete / pending / approve / reject / placement), `questions.ts` (list / get / metrics / like / dislike / attempt / create / update / link video (`null` unlinks) / delete), `comments.ts` (thread / create / reply / delete), `queryKeys.ts` (TanStack keys; `teams`, `roadmaps`, `videos`, `questions` and `users` prefix their item keys, so list invalidations pass `exact: true`), `types.ts`.
- `src/auth/session.ts`: `useSession()` (`Me`, `null` when anonymous) and `useLogout()`; `RequireSession` (`roles?`) guards a route: loading list, anonymous → `/?returnUrl=<path+search>`, wrong role → forbidden state, query error → `ApiErrorState`.
- `src/components/`: `AppShell` (layout route: sidebar, topbar, bottomnav), `Sidebar` (shared by desktop and drawer), `NavDrawer` (Radix Dialog portaled into `.ec-frame`; `Esc` handled on the content like `Modal`), `navigation.ts` (`navItemsFor(session)`; visitors get the user items, all but Trilhas pointing to login; `NavItem.end` for exact matching, set on "Meu perfil"), `PageState` (TelaEstados variants plus `uploadBlocked` from TelaEnvioBloqueado; `headingLevel={1}` when the state is the whole page), `ApiErrorState` (`401` session expired, `403`, `404`, else `detail` + retry; optional `title` and `headingLevel`), `LoadingList`, `Icon`.
  - Frame: `AppFrame` (`AppFrameContext` with the `.ec-frame` element for portals, `useAppFrame()`, `useTopbar({ title, backTo? })`: mobile topbar title, with "Voltar" only when `backTo` is set).
  - Feedback: `Toaster` (`ToasterProvider`, Radix Toast portaled into the frame; Radix provides the live region: success `background` / polite, errors `foreground` / assertive, so cards carry no `role`; `Esc` inside a dialog closes the dialog, not the toast) and `useToast()` (`success`, `error` with the API `detail`).
  - Dialogs (all on `Modal`, Radix Dialog with focus trap, `Esc` (also handled on the content, so it works while a toast is open), inline error alert, pending state): `NameDialog` (create / rename, Zod), `TransferManagerDialog`, `DisbandDialog` (typed name to confirm), `ConfirmDialog` (destructive confirm for every remove / ban; optional `returnFocus` ref overrides the opener on close), `RoadmapDialog` (create / edit title and open access; parent and position fixed by the caller), `RejectVideoDialog` (required reason, max 500); `FieldError` and `describedBy()` link field errors.
  - Verdicts and metrics: `verdicts.ts` (order, abbreviations, classes, icons, shares, AC rate), `Verdict`, `VerdictChart` (`ec-chart`), `KpiGrid` (`ec-kpi` cards), `MetricKpis` (team KPIs through `KpiGrid`).
  - Teams and groups: `members.ts` (`orderedMembers`, `isMember`), `MemberBadges` (`ManagerBadge`, `MemberBadge`), `MemberSlots` (card slots, free slots, limit), `MemberList` (detail list with meta; `linkTo` makes each row a link), `CommunityCard` (card grid, card, `JoinButton`), `CommunityDetail` (loader, header with crumbs, actions and dialog wiring, members section shared by both detail pages), `Tabs` (Radix Tabs with counts).
  - Badges: `Badges` (`AccessBadge`, `VideoStatusBadge`, `QuestionKindBadges`, `BannedBadge`, `UploadBanBadge`, `TeamBadge` (link to the team)).
  - Profiles: `ProfileView` (header, badges, KPIs, verdict chart and lists; shared by both profile pages), `profileQuestions.ts` (`profileQuestionRows`: solved / tried rows joined with `GET /api/questions` for the origin), `ProfileQuestionLists` (sections on desktop, tabs on mobile).
  - Roadmaps: `roadmapTree.ts` (`roadmapQuery(id)` (shared detail query), `useRoadmapAncestors(roadmap)` → root-first `{ ancestors, isPending }`, one `getRoadmap` per level; `useRoadmapOptions()` → `{ options: { id, label: 'Grafos › Caminhos mínimos', depth }[], isPending }` in tree / position order), `RoadmapCrumbs` (Trilhas › ancestors › current), `roadmapInput.ts` (full `PUT` bodies; `nextPosition(siblings)`: highest position + 1, since deletes leave gaps), `useRoadmapWrites` (create / update with cache, toast and navigation; `useRoadmapCache`).
  - Reorder (admin): `useReorder` (local order, `moveUp` / `moveDown` / `moveTo`, `isDirty`, `reset`, `changed()` with gap-free positions), `useDragRows` (native HTML5 drag props per row), `ReorderControls` (`ReorderHandle`, "Mover para cima/baixo" buttons, `ReorderAnnouncer` live region), `useSaveOrder` (one `PUT` per change, waits for all via `settleAll`, toasts, refetch on settle), `SaveOrderButton`.
  - Videos: `videoAccess.ts` (`videoQuery(id)`), `VideoPlayer` (YouTube no-cookie iframe, else external link), `VideoForm` (React Hook Form + Zod: YouTube URL, title, `mm:ss` duration, required roadmap select (upload only)), `videoPlacement.ts` (`placementsFor`: the `PUT /placement` calls an approval or move needs, among approved videos only), `VideoBans` (`BanUploaderButton`, `BannedUploaders`).
  - Reactions and authorship: `Reactions` (buttons with `aria-pressed`, or read-only counts), `ReactionControl` (like / dislike mutation writing the returned `Reaction` into the item cache), `authorship.ts` (`parseRouteId`, `canModifyAuthored`: author or admin), `AuthorActions` (Editar + Remover with `ConfirmDialog`, drops the removed item's cache).
  - Comments: `CommentThread` (form, recursive tree, inline reply, remove; removed comments keep their replies; focus returns to "Responder" after a reply, to the thread heading after a remove), `commentTree.ts` (`countVisibleComments`).
  - Questions: `questionStatus.ts` (`questionStatusOf(profile, id)` → solved / tried + `lastVerdict` / untried; `questionOrigin`: "Autoral" or the URL host), `questionFilters.ts` (search key without case or accents, kind chips as a union, video chip intersecting), `VerdictPicker` (radio `fieldset`, native arrow keys).
  - Helpers: `format.ts` (`formatDate`, `formatDuration`, `formatTotalDuration`, `formatPosition`, `formatRelative` with injectable `now`, past 30 days a date; `parseDuration`), `youtube.ts` (`youTubeId` accepts only YouTube watch / `youtu.be` / embed / shorts links with an 11-char id; `youTubeEmbedUrl` uses `youtube-nocookie.com`), `httpUrl.ts` (absolute `http(s)` URL or `null`; nothing else is linked), `userName.ts` (initials), `gap.ts`, `paths.ts` (app routes for roadmaps, videos, questions and teams; `myProfilePath`, `profilePath(id)`, `profilePathFor(session, id)` → `/perfil` for the own id), `settleAll.ts` (awaits every promise, then throws the first failure), `retryUnlessNotFound` (query `retry` that stops on `404`).
- `src/pages/`: one per route above.
- `src/styles/`: copied `tokens.css` / `ec.css` (never edited); `app.css` holds the only app-level rules (full-page frame, hero title size, bottomnav button, fixed toast viewport and dialog scrim, card title link, player iframe, video title size, comment text wrapping and reply depth, form column width, option title, question likes column, long-text breaking, team badge link, profile name size and two-column profile grid).
- After a mutation: create → new detail page; remove, disband or leave → list or parent (the removed item's cache is dropped); join stays, a join `409` refetches the list and detail; reactions write the returned counts into the cache. Success → toast; dialog and form errors inline; button errors → error toast.

## API and Session

- Dev server proxies `/api` and `/health` to `BACKEND_URL` (default `http://localhost:5254`), so the `EpicCoders.Session` cookie is same-origin. The backend has no CORS; production must also serve the SPA and the API from one origin.
- Login is a full-page navigation to `/api/auth/login?returnUrl=<path>` (`returnUrl` optional); the backend returns to the SPA, and `?loginError=deactivated|failed` on the landing URL means a failed login. Docker and `dotnet run` both default `Frontend:Url` to `http://localhost:5173/`; the GitHub OAuth app needs the 5173 callback URL (see `bruno/auth/callback.md`).
- Logout is `POST /api/auth/logout`. The session is read with `GET /api/auth/me` (`role`: `user` or `admin`).
- `401` → logged out state; `403` → forbidden message; every error body is `application/problem+json`, show its `detail`.
- Admins have no user profile (`GET /api/users/me` answers `404`), cannot join teams or groups, react or record attempts: hide those actions for `role === 'admin'`.
- Anonymous visitors can browse open roadmaps only (`GET /api/roadmaps`, `GET /api/roadmaps/{id}`).
- Pending and rejected videos are visible only to their author and admins; show their `status`; rejected ones show `rejectionReason`.
- Author names come from `authorUsername` (null → generic label); `GET /api/users/{authorId}` answers `404` for admin and deactivated authors, so a profile link must handle `404`.
- Deleted comments arrive with `isDeleted: true` and the text `[comentário removido]`; keep them in the thread with their replies.
- Verdicts: `Accepted`, `WrongAnswer`, `TimeLimit`, `MemoryLimit`, `RuntimeError`, `CompilationError`, `IdlenessLimitExceeded`, `SecurityViolation`.

## Rules

- UI in pt-BR; strings in `src/i18n/pt-BR.ts`, never hardcoded in components.
- Accessibility WCAG 2.2 AA: keyboard navigation, visible focus, ARIA; a verdict or status is never conveyed by color alone (label or icon too).
- Small reusable components in `src/components`, screens in `src/pages`, API calls only in `src/api` (typed, one function per endpoint).
- Every piece of data comes from the real API. Read the contract before typing a DTO. Never invent endpoints; record a missing one in `docs/api_gaps.md` (create it if absent: design need, missing endpoint, workaround).
- Responsive from 390 px (mobile) to 1440 px+ (desktop).
- No obvious comments.

## Commands

From `frontend/`, with the backend running (see `AGENTS.md`):

- Docker: the `frontend` service (`frontend/Dockerfile`) builds the app and serves it with nginx on 5173; `frontend/nginx.conf` proxies `/api` and `/health` to the backend, keeping the `Host` header so the OAuth callback stays on 5173.
- `npm run dev` (http://localhost:5173), `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`
- `npm run test:e2e` (first time: `npx playwright install chromium`)
