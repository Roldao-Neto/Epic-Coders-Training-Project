# Plan: Teams — create, update, disband

Roadmap: Phase 3 (Backend Feature Slices) → Teams — "Create (creator = manager = first member), update, disband (soft)"
Goal: Users create, rename, read and soft-disband teams through `/api/teams`, with the manager as the only one allowed to change a team.

## Steps

- [x] Shared plumbing: `backend/Authorization/ClaimsPrincipalExtensions.cs` (`GetAccountId()` from `NameIdentifier`, used by `AuthController.Me` too); `backend/Services/DomainExceptions.cs` (`NotFoundException`, `ForbiddenException`, `ConflictException`, `InvalidInputException`); `backend/Controllers/DomainExceptionFilter.cs` mapping them to 404/403/409/400 `ProblemDetails`, registered in `AddControllers` options.
- [x] DTOs in `backend/Contracts/`: `TeamNameRequest(Name)` (`[Required]`, `[MaxLength(64)]`), `TeamResponse(Id, Name, CreationDate, CreatorId, ManagerId, Members)` and `TeamMemberResponse(Id, Username)`.
- [x] `backend/Services/TeamService.cs` (registered scoped): `CreateAsync` (caller must be a `User` without a team; blank name rejected; creator = manager = first member; fresh `Metric`), `GetAsync` (404 when missing or disbanded), `RenameAsync` and `DisbandAsync` (manager only; disband sets `DeletedWhen` and clears the members' `TeamId`).
- [x] `backend/Controllers/TeamsController.cs`: `POST /api/teams` → 201 + `Location`, `GET /api/teams/{id}` → 200, `PUT /api/teams/{id}` → 200, `DELETE /api/teams/{id}` → 204.
- [x] Bruno `bruno/teams/`: `create` (stores `teamId` runtime var), `get`, `rename`, `disband`; each sends `{{sessionCookie}}` and asserts 401 without it, the success status with it.
- [x] Tests: `backend/tests/EpicCoders.Tests/Services/TeamServiceTests.cs` (invariants above, incl. admin caller → 403, user already in a team → 409, non-manager → 403, disbanded → 404) and `backend/tests/EpicCoders.Tests/Controllers/TeamsEndpointsTests.cs` (status codes, `Location`, 400 on invalid name, 403 on a seeded team managed by someone else).
- [x] Docs: `Teams` section in `docs/backend_guidelines.md` (endpoints, rules, error mapping), `docs/test_guidelines.md`; full suite green.

## Notes

- A team member is a `User`; `Admin` accounts cannot own or join teams (403).
- Disband frees the members (clears `TeamId`) so they can join another team; `Creator`/`Manager` references and the row stay (soft delete rule).
- `DomainExceptionFilter` is the slice-level stand-in for the phase-4 global error middleware; later slices reuse the same exceptions.
- No schema change: name length is request validation (backend guidelines), so no migration.
