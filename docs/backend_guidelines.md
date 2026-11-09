# Backend Guidelines

## Rules:

- No hard deletes. Deletion is always soft: set the nullable `DeletedWhen` and keep the row and its references (audit, moderation and legal evidence).
- Account deletion is deactivation: revoke login and the GitHub OAuth link, keep the account's content and references.
- Deleted comments stay in the thread: the row is kept, the text is never returned, and the API renders `[comentário removido]` in its place.
- Migrations must be always auto-generated and never written from scratch.

## Schema Conventions

Configurations live in `backend/Data/Configurations/`, one per entity, applied by `AppDbContext` via `ApplyConfigurationsFromAssembly`. Every relationship is declared exactly once with a named shadow FK (`<Navigation>Id`); nothing relies on EF conventions.

- TPH: `Account` maps to `Accounts`; discriminator column `AccountType` with values `user` (`User`) and `admin` (`Admin`).
- Delete behavior: `Restrict` on every FK. Join tables hold plain links (no soft-delete columns) and only unliking/unjoining removes rows there.
- Unique indexes: `Accounts.Username`, `Accounts.Email`.
- One-to-one `Metric` owners use unique shadow FKs: `Metrics.UserId`, `Metrics.TeamId`, `Metrics.QuestionId`.
- Strings: every string column is `text`; `HasMaxLength` is declared only in `Accounts`, where the limit comes from outside the system. Limits on free text (`Team.Name`, titles, `Comment.Text`, paths, URLs) belong to request validation.

| Column | Length | Reason |
| --- | --- | --- |
| `Accounts.AccountType` | 8 | TPH discriminator |
| `Accounts.Username` | 39 | GitHub username limit |
| `Accounts.Email` | 254 | RFC 5321 address limit |

Join tables (composite PK):

| Table | PK columns |
| --- | --- |
| `QuestionSolved` | `UserId`, `QuestionId` |
| `QuestionTried` | `UserId`, `QuestionId` |
| `QuestionLikes` | `QuestionId`, `UserId` |
| `QuestionDislikes` | `QuestionId`, `UserId` |
| `VideoLikes` | `VideoId`, `UserId` |
| `VideoDislikes` | `VideoId`, `UserId` |
| `StudyGroupMembers` | `StudyGroupId`, `UserId` |

Npgsql defaults: `string` → `text`, `DateTime` → `timestamptz` (services write UTC), `TimeSpan` → `interval`.

## Future Rules (not in the MVP):

- PII anonymization for deactivated accounts (username, email); content is never erased.

## References

- Class Diagram for Backend: `docs/class_diagram.md`
