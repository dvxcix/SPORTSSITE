# Security attachment/MFA release

Task branch codex/security-attachments-mfa started from canonical f7a0b0256; reconcile NBA Cup schedule commit 1dcf87c56 before release. Preserves required recovered NFL ancestry. Separate from billing draft PR173.

Owner explicitly authorized fixing admin MFA, private attachments and upload validation and deploying after checks. No financial operations or feature enablement.

Focused tests 13/13, full TypeScript and scoped ESLint passed. IAB desktop 1440x900 and phone 390x844 light/dark checked. Upload chooser automation stalled; backend upload tests passed. Local screenshot evidence remains in the original workspace outputs/security-release-20261211.

Source migration 20261211163556_secure_media_attachments.sql is individually applied; record actual production receipt and migration completion in hub/docs/operations/security-media-20261211.md. Do not replay.

Existing legacy image migration uses MFA admin-only /admin/media-privacy, five images per request: download original, copy private, compare SHA-256, exact-reference rewrite, remove old public object. Original ownership UUIDs survive deleted accounts. No content sent to others.

VOLT remains admin-only, paid credits off. Included $10 active-membership monthly allowance is a pending launch requirement, not funded or enabled. Whop sandbox remains deferred.
