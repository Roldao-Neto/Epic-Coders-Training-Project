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

## Stack

`frontend/` starts minimal (React, Vite, Tailwind, Vitest, Playwright); install each library below in the first step that uses it.

- React + TypeScript (`strict`), Vite, oxlint
- Design CSS (`tokens.css`, `ec.css`) plus Tailwind CSS v4 (`@tailwindcss/vite`) for layout, light and dark themes
- Radix UI primitives (unstyled) for dialogs, tabs, toasts and menus, styled with `ec-*` classes; no shadcn/ui, its styles would compete with `ec.css`
- React Router, TanStack Query (server state), React Hook Form + Zod (forms)
- Recharts (verdict metrics)
- Vitest + Testing Library (unit), Playwright (main flows, `e2e/`)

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
- Every piece of data comes from the real API. Read the contract before typing a DTO. Never invent endpoints; record missing ones in `docs/api_gaps.md`.
- Responsive from 390 px (mobile) to 1440 px+ (desktop).
- No obvious comments.

## Commands

From `frontend/`, with the backend running (see `AGENTS.md`):

- `npm run dev` (http://localhost:5173), `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`
- `npm run test:e2e` (first time: `npx playwright install chromium`)
