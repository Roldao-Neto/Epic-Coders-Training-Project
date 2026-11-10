# Plan: Teams — join/leave, max 3 members

Roadmap: Phase 3 (Backend Feature Slices) → Teams — "Join/leave, max 3 members enforced"
Goal: Users join an active team with free slots and leave it, with the 3-member cap and one-team-per-user rule enforced by `TeamService`.

## Steps

- [x] `TeamService.JoinAsync(callerId, teamId)` (caller is a `User` without a team, team active, fewer than `TeamService.MaxMembers` = 3 members; else 403/404/409) and `LeaveAsync(callerId, teamId)` (caller must be a member, else 409; the manager cannot leave, 409: transfer or disband first).
- [x] `TeamsController`: `POST /api/teams/{id}/members` → 200 `TeamResponse`, `DELETE /api/teams/{id}/members/me` → 204.
- [x] Bruno: `bruno/teams/join.bru` (seq 5) and `leave.bru` (seq 6) on the `otherTeamId` env var (a team of a second account, added empty to `Local.bru`); 401 without session, 200/204 with it.
- [x] Tests: `TeamServiceTests` (join adds member, 4th member → 409, already in a team → 409, admin → 403, disbanded → 404, leave frees the user, non-member leave → 409, manager leave → 409) and `TeamsEndpointsTests` (join 200 on a seeded team, full seeded team 409, leave 204 then not listed, manager leave 409).
- [x] Docs: extend the `Teams` table/rules in `docs/backend_guidelines.md`, `docs/test_guidelines.md`; full suite green.

## Notes

- Join is open (no invites in the roadmap): any user without a team may join any active team with a free slot.
- Known limit: two simultaneous joins can both pass the count check and exceed 3. Accepted for the MVP; a row lock or check constraint belongs to phase 4 hardening.
- No schema change.
