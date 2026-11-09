# ROADMAP

Implementation order for the MVP defined in `AGENTS.md`. Domain model: `docs/class_diagram.md`.

**Per-slice loop** (applies to every feature in phase 3): DTOs → service with invariants → controller → Bruno collection → xUnit tests → update docs.

## 1. Foundation — Schema & Database

- [x] Compose + Postgres + env config (`compose.yaml`, `.env.example`)
- [x] Class diagram
- [x] Entities (`backend/Models/`)
- [x] `AppDbContext` + DI registration + connection string
- [x] Entity configurations (`backend/Data/Configurations/`): TPH for `Account`, unique indexes (`Username`, `Email`), string lengths, FKs with `Restrict` delete, N:N join tables
- [x] `InitialCreate` migration, applied on the container, tables verified

## 2. Authentication & Authorization (current)

- [x] GitHub OAuth: login + callback
- [ ] Token/session issuing
- [ ] Roles: user, admin
- [ ] Endpoints: login, callback, me, logout
- [ ] Protected routes + Bruno collection + tests

## 3. Backend Feature Slices

Order: Teams → Study Groups → Questions → Videos → Roadmaps → Comments → Profiles & Metrics.

### Teams

- [ ] Create (creator = manager = first member), update, disband (soft)
- [ ] Join/leave, max 3 members enforced
- [ ] Manager transfer

### Study Groups

- [ ] Create, update, disband (soft)
- [ ] Join/leave (many-to-many)
- [ ] Manager transfer

### Questions

- [ ] Create, update, soft delete; external flag; statement/solution paths
- [ ] Like/dislike toggle
- [ ] Mark solved/tried (updates user and question metrics)
- [ ] Optional link to a video

### Videos

- [ ] Create, update, soft delete
- [ ] Like/dislike toggle
- [ ] List attached questions

### Roadmaps

- [ ] Create, update, soft delete
- [ ] Tree navigation (parent/children)
- [ ] Open-access flag enforcement
- [ ] Attach videos

### Comments

- [ ] Create on videos, soft delete (author only)
- [ ] Nested replies

### Profiles & Metrics

- [ ] User profile: metrics, solved/tried lists
- [ ] Team metrics view
- [ ] Question metrics view

## 4. Hardening & Release Prep

- [ ] Global error-handling middleware
- [ ] OpenAPI/Swagger UI
- [ ] Dockerize backend (`ConnectionStrings__Default` override, compose service)
- [ ] Dev seed data
- [ ] Full suite green (guidelines: `docs/test_guidelines.md`)

## 5. Frontend

Guidelines: `docs/frontend_guidelines.md`.

- [ ] Login (GitHub)
- [ ] Teams and study groups
- [ ] Questions, videos, roadmaps, comments
- [ ] Profiles & metrics

## 6. Post-MVP

- [ ] PII anonymization for deactivated accounts (rule in `docs/backend_guidelines.md`)
- [ ] Admin privileges definition
- [ ] Multi-institution expansion
