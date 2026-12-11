# Admin MFA and attachment security

Owner-authorized scoped security release. Separate from Whop billing draft PR173.

Source migration: 20261211163556_secure_media_attachments.sql. Individually applied production receipt: 20261211175820_secure_media_attachments. Do not replay. Postflight confirms private bucket, service-only registry and repair RPC, and removal of the two direct media-write policies. Restrictive policies deny direct writes even if permissive policies are added later.

New images for messages, posts and stories are served through current content RLS checks, with original-author binding. Public-post artwork still works for guests. Own draft previews, account privacy, creator/group access, expired stories and legitimate forwarding retain their existing content rules. Private images use no-store responses. Public avatars and banners remain public.

Image decoder checks actual raster MIME, dimensions, frames and decoded pixel count, re-encodes without metadata/appended content, preserves animation and auto-orients photos. Admin uploads use the shared fresh role/MFA gate. Cookie admin operations fail closed when assurance is unavailable.

Existing legacy image preflight: 100 files. Migration runs only through the MFA admin repair tool in batches of five; it verifies SHA-256 equality, rewrites exact references, then removes the original public object. Files from deleted accounts retain their original ownership UUID. Completion and old-URL denial are verified after production release.

Validation: focused unit/route/PostgreSQL tests; full TypeScript; scoped ESLint; desktop 1440x900 and phone 390x844 light/dark IAB review. Browser file chooser automation stalled; upload APIs were tested independently. No messages were sent to real users. Evidence remains in outputs/security-release-20261211 in the original workspace.

VOLT stays admin-only and public purchases off. Real Whop transaction verification remains pending. The owner-requested included $10 monthly active-membership allowance is a future launch requirement; no blanket grant or public enablement occurred.

Production source c656e3a3a4203416509a0458472c6ddc0df0bab3, deployment dpl_FTdRoiptYiZBezdWkY4JFo4xMsVW READY with www.slipsurge.com assigned. PR174 merged. 100/100 legacy files migrated with equal SHA-256 bytes; 20 admin receipts; 0 public originals or old local-post/message references remain. Anonymous checks: all 100 old public links HTTP400, public NBA/NFL artwork HTTP200. Existing MLB visibility still denies guest artwork. Content privacy fingerprint remained unchanged. A final small follow-up makes signed-out private-message image denial return404 without invoking an authenticated-only RLS helper. No paid products/credits enabled.

135 production source smoke checks and 26 combined regression tests pass. Whop financial transaction verification remains incomplete and separate.
