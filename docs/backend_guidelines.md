# Backend Guidelines

## Rules:

- No hard deletes. Deletion is always soft: set `is_deleted` and `deleted_when`, keep the row and its references (audit, moderation and legal evidence).
- Account deletion is deactivation: revoke login and the GitHub OAuth link, keep the account's content and references.

## Future Rules (not in the MVP):

- PII anonymization for deactivated accounts (username, email); content is never erased.

## References

- Class Diagram for Backend: `docs/class_diagram.md`
