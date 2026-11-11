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

## Stack

Installed: React + TypeScript (`strict`), Vite, oxlint, Tailwind CSS v4 (`@tailwindcss/vite`), React Router, TanStack Query, Radix Dialog, Toast and Tabs, React Hook Form + Zod (`@hookform/resolvers`), Vitest + Testing Library, Playwright. Install the rest in the first step that uses it.

- Design CSS (`tokens.css`, `ec.css`) for components, Tailwind only for layout, light and dark themes
- Radix UI primitives (unstyled) for dialogs, tabs, toasts and menus, styled with `ec-*` classes; no shadcn/ui, its styles would compete with `ec.css`
- React Hook Form + Zod (forms); verdict metrics use the design's CSS chart (`ec-chart`), no Recharts

## Structure

Routes (pt-BR, keep the paths stable; later items replace the `PlaceholderPage`s):

| Route | Access |
| --- | --- |
| `/` | Login page; a signed-in account is redirected to the safe `returnUrl` or `/trilhas` |
| `/trilhas` | Anyone, visitors included |
| `/questoes`, `/times`, `/times/:id`, `/grupos`, `/grupos/:id` | Any signed-in account |
| `/perfil` | `user` only |
| `/moderacao` | `admin` only |
| `*` | Not found state |

- `src/App.tsx`: providers and `AppRoutes` (exported for tests).
- `src/api/`: `http.ts` (`apiFetch`, `ApiError` with `status` / `title` / `detail` from the problem body), `auth.ts` (`getMe`, `logout`, `loginUrl` accepting only safe relative `returnUrl`s: same rule as the backend `PostLoginRedirect`), `teams.ts` (`teamMaxMembers`, list / get / metrics / create / rename / disband / transfer / join / leave), `studyGroups.ts` (same without metrics), `users.ts` (`getUser`), `queryKeys.ts` (TanStack keys; `teams` prefixes `team(id)` and `teamMetrics(id)`, so list invalidations pass `exact: true`), `types.ts`.
- `src/auth/session.ts`: `useSession()` (`Me`, `null` when anonymous) and `useLogout()`; `RequireSession` (`roles?`) guards a route: loading list, anonymous → `/?returnUrl=<path+search>`, wrong role → forbidden state, query error → `ApiErrorState`.
- `src/components/`: `AppShell` (layout route: sidebar, topbar, bottomnav), `Sidebar` (shared by desktop and drawer), `NavDrawer` (Radix Dialog portaled into `.ec-frame`), `navigation.ts` (`navItemsFor(session)`; visitors get the user items, all but Trilhas pointing to login), `PageState` (TelaEstados variants), `ApiErrorState` (`401` session expired, `403`, `404`, else `detail` + retry), `LoadingList`, `Icon`.
  - Frame: `AppFrame` (`AppFrameContext` with the `.ec-frame` element for portals, `useAppFrame()`, `useTopbar({ title, backTo })` for the mobile "Voltar" topbar).
  - Feedback: `Toaster` (`ToasterProvider`, Radix Toast portaled into the frame; Radix provides the live region: success `background` / polite, errors `foreground` / assertive, so cards carry no `role`) and `useToast()` (`success`, `error` with the API `detail`).
  - Dialogs (all on `Modal`, Radix Dialog with focus trap, `Esc`, inline error alert, pending state): `NameDialog` (create / rename, Zod), `TransferManagerDialog`, `DisbandDialog` (typed name to confirm); `FieldError` and `describedBy()` link field errors.
  - Verdicts and metrics: `verdicts.ts` (order, abbreviations, classes, icons, shares, AC rate), `Verdict`, `VerdictChart` (`ec-chart`), `MetricKpis`.
  - Teams and groups: `members.ts` (`orderedMembers`, `isMember`), `MemberBadges` (`ManagerBadge`, `MemberBadge`), `MemberSlots` (card slots, free slots, limit), `MemberList` (detail list with meta), `CommunityCard` (card grid, card, `JoinButton`), `CommunityDetail` (loader, header with crumbs, actions and dialog wiring, members section shared by both detail pages), `Tabs` (Radix Tabs with counts).
  - Helpers: `format.ts` (`formatDate`, `dd/mm/aaaa`), `userName.ts` (initials), `gap.ts`, `retryUnlessNotFound` (query `retry` that stops on `404`).
- `src/pages/`: `LoginPage`, `PlaceholderPage`, `TeamsPage`, `TeamDetailPage`, `StudyGroupsPage`, `StudyGroupDetailPage`.
- `src/styles/`: copied `tokens.css` / `ec.css` (never edited); `app.css` holds the only app-level rules (full-page frame, hero title size, bottomnav button, fixed toast viewport and dialog scrim, card title link).
- After a mutation: create → new detail page; disband or leave → list (disband drops the detail cache); join stays, a join `409` refetches the list and detail. Success → toast; dialog errors inline; button errors → error toast.

## API and Session

- Dev server proxies `/api` and `/health` to `BACKEND_URL` (default `http://localhost:5254`), so the `EpicCoders.Session` cookie is same-origin. The backend has no CORS; production must also serve the SPA and the API from one origin.
- Login is a full-page navigation to `/api/auth/login?returnUrl=<path>` (`returnUrl` optional); the backend returns to the SPA, and `?loginError=deactivated|failed` on the landing URL means a failed login. Local dev needs `FRONTEND_URL=http://localhost:5173/` plus the 5173 callback URL (see `bruno/auth/callback.md`).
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

- `npm run dev` (http://localhost:5173), `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`
- `npm run test:e2e` (first time: `npx playwright install chromium`)
