# AGENTS.md

## Rules

- Never do git commands, only the human user is allowed to do them. If requested, you must list the commands the user must execute.
- After finishing a coding task or feature, always perform all tests and update the documentation.
- All documentation is supposed to be as clean as possible for human reading, so it must be concise. Do not explain concepts, the code must document itself with meaningful variable and function names.

## Project Overview

Epic Coders platform for training and teaching the students of the Competitive Programming project from UNIFEI. The platform is supposed to help the professors on the training of new students and creating a community with previous and current members, with possible future expansion for other institutions.

Currently, the project is in the first development stage, with no code. The MVP aims to follow the following steps:

1) build a basic authentication and authorization system (GitHub only for the MVP).
2) Program the Backend First with no Frontend.
3) Write tests and validate the code, help the user manually test the endpoints with Bruno.
4) Program the Frontend.

System admin priviledges have not been decided just yet. The goal is to be the standart first now.

## Where to Search for Information Before Coding

- Backend and Postgres Instructions: `docs/backend_guidelines.md`
- Frontend Instructions: `docs/frontend_guidelines.md`
- Test Instructions: `docs/test_guidelines.md`

## Build and Test Commands

Ensure `.env` is correctly set. Both paths use port 5254 (and the Docker frontend uses 5173, like `npm run dev`), so run one at a time.

Full stack (Docker):

```bash
docker compose up -d --build         # postgres_db, backend on http://localhost:5254 (migrations on startup), frontend on http://localhost:5173
docker compose ps                    # wait for healthy
SEED_DEV_DATA=true docker compose up -d --build   # optional dev seed data (Development only, idempotent)
```

Local `dotnet run`:

```bash
docker compose up -d postgres_db     # database only
docker compose ps                    # wait for postgres_db: healthy

cd backend
ASPNETCORE_ENVIRONMENT=Development dotnet ef database update   # apply migrations
dotnet build
dotnet run --launch-profile http   # Swagger UI at http://localhost:5254/swagger
Database__SeedOnStartup=true dotnet run --launch-profile http   # optional dev seed data
```

Tests (either path; both csproj files set `TreatWarningsAsErrors`):

```bash
cd backend
dotnet test tests/EpicCoders.Tests
```

Release gate:

```bash
scripts/release-gate.sh [--bruno]   # release gate: build (warnings as errors), full suite incl. Postgres, optional Bruno
```

Frontend (backend running on port 5254; dev server proxies `/api`):

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173
npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e                     # first time: npx playwright install chromium
```

Verify the schema:

```bash
docker compose exec postgres_db psql -U epic -d epic_coders -c '\dt'
```

## Technologies

- Docker Compose
- Database: PostgreSQL
- Backend: ASP.NET
- Frontend: React + TypeScript + Vite, Tailwind CSS (details in `docs/frontend_guidelines.md`)
