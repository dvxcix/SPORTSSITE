# Sportsbook What's new preview, awaiting owner approval

Status update: owner subsequently approved this preview, requested GIF autoplay,
and the release is now live. The original preview instructions below are kept
as history. See odds-board-loading-and-gif-2026-12-03.md and the announcement
operations note for the guarded publication receipt. Do not republish/reset it.

Branch: codex/sportsbooks-whats-new-preview-20261203, from main53aea5cd.
DO NOT PUBLISH until the owner approves the captured preview. This is explicitly
required by their current handoff. No main merge or production SQL is authorized
before that approval. Existing unrelated dirty checkout remains preserved.

Supplied MP4/WebP/poster copied to public/images/changelog with exact hashes.
Shared ChangelogMedia supports video, pause/play, PNG reduced-motion/failure
fallbacks. Existing images remain direct SafeImage URLs. Native announcement
image clients and admin thumbnails use the PNG. Source JSON/new UUID/guarded
publication SQL are under hub/docs/operations/announcements/.

Verified27 distinct brands, counting protected Novig once. Read-only NBA/NFL
current prices cover26 streamed brands; Caesars existing captures are current
today. Actual menus contain28 variants and the named controls exist. Instructions
corrected; no universal side-by-side or per-market coverage claim.

Actual popup/update panel reviewed at1440x960 and390x844, Light/Dark;8 screenshots
plus reduced-motion screenshot. Video playback/pause and still fallback verified.
15 focused/135 production source checks, TypeScript/scoped lint pass. Publication
guards, safe retries/conflicts and preservation of old dismissals tested locally.
The localhost:4195 helper is left running for owner review in the in-app browser.

No production announcement/dismissal writes or main changes. Production read
confirmed0 rows matching the candidate title/UUID. Follow the exact post-approval
order in the operations note: main deployment, live asset hash verification,
guarded insert, real alert/history verification. Do not replay migrations.
