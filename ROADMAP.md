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

## 2. Authentication & Authorization

- [x] GitHub OAuth: login + callback
- [x] Token/session issuing
- [x] Roles: user, admin
- [x] Endpoints: login, callback, me, logout
- [x] Protected routes + Bruno collection + tests

## 3. Backend Feature Slices

Order: Teams → Study Groups → Questions → Videos → Roadmaps → Comments → Profiles & Metrics.

### Teams

- [x] Create (creator = manager = first member), update, disband (soft)
- [x] Join/leave, max 3 members enforced
- [x] Manager transfer

### Study Groups

- [x] Create, update, disband (soft)
- [x] Join/leave (many-to-many)
- [x] Manager transfer

### Questions

- [x] Create, update, soft delete; external flag; statement/solution paths
- [x] Like/dislike toggle
- [x] Mark solved/tried (updates user and question metrics)
- [x] Optional link to a video

### Videos

- [x] Create, update, soft delete
- [x] Like/dislike toggle
- [x] List attached questions

### Roadmaps

- [x] Create, update, soft delete
- [x] Tree navigation (parent/children)
- [x] Open-access flag enforcement
- [x] Attach videos

### Comments

- [x] Create on videos, soft delete (author only)
- [x] Nested replies

### Profiles & Metrics

- [x] User profile: metrics, solved/tried lists
- [x] Team metrics view
- [x] Question metrics view

### Ownership & Moderation (change request)

- [x] Questions: account-owned (author or admin edit/delete), configurable limits, list filters
- [x] Videos: uploads into a roadmap, admin approval for user uploads (pending/approved/rejected), admin placement
- [x] Roadmaps: admin-controlled order of roadmaps and videos
- [x] Moderation: admin edit/soft delete of any comment/video/question/roadmap; video-posting ban

## 4. Hardening & Release Prep

- [x] Global error-handling middleware
- [x] OpenAPI/Swagger UI
- [x] Dockerize backend (`ConnectionStrings__Default` override, compose service)
- [x] Admin emails config: accounts whose email is listed (`.env`) become admins at login
- [x] Dev seed data
- [x] Full suite green (guidelines: `docs/test_guidelines.md`)

## 5. Frontend (current)

Guidelines: `docs/frontend_guidelines.md`.

- [ ] Login (GitHub)
- [ ] Teams and study groups
- [ ] Questions, videos, roadmaps, comments
- [ ] Profiles & metrics

## 6. Post-MVP

- [ ] PII anonymization for deactivated accounts (rule in `docs/backend_guidelines.md`)
- [ ] Admin privileges definition
- [ ] Multi-institution expansion
