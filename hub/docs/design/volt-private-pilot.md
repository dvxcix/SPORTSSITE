# VOLT private pilot

Scope: administrator-only research companion, Claude Messages API, no credit sales, no public rollout. Existing Next.js/Anthropic stack is extended; no second agent hosting stack or collector is introduced.

## Interface contract

VOLT remains a floating companion. Desktop opens a 440px right-hand panel; phones use an inset sheet bounded by the visual viewport. The research page remains the source of context. Header: actual VOLT, Spark name, Private pilot, history, customization and close. A stable bottom composer supports send/stop; source cards link to the real research workspace. Saved chats and Spark settings replace the panel body rather than stacking dialogs.

Use SlipSurge surface/text/border/accent tokens, Geist, 8/12/16/24px spacing, existing mascot silhouette, restrained shadows. No new logo, marketing illustration or competing navigation. Readable messages, compact source evidence, no decorative statistics. Loading, failed, interrupted and unavailable data are explicit. Animation respects reduced motion. Paid credits remain disabled in server code and UI.

## References inspected

- Mobbin Asana floating assistant: https://mobbin.com/screens/f2b651ef-bce1-464c-9c47-52f2fb187238
- Mobbin HoneyBook assistant: https://mobbin.com/screens/fa243020-70b3-41a7-94c1-50e5d51c7355
- Mobbin ChatGPT source/activity separation: https://mobbin.com/screens/b045e2cd-4f54-424a-97f6-4c5954f0c1e1
- Mobbin ChatGPT iOS composer: https://mobbin.com/screens/9c13ada9-0c95-45c8-9932-d20010b96e14
- Mobbin DoorDash chat history sheet: https://mobbin.com/screens/4fbbe5c4-e614-4170-a996-1ab1a0d73ed0

Uizze ui-taste research, operation, mobile state/performance and visual-verification playbooks were read, including the attributed AppLlama-derived guidance (pinned revision dd5caaec3d5d50ad7fc0324da238119c6b7c3707). Neither a Uizze nor AppLlama paid catalogue connector is available; no catalogue access is claimed. Comparison target is the existing SlipSurge design system, not an invented brand image.

## Required checks

- Guest/member API denial and no member pilot launcher; fresh authoritative administrator gate.
- Chat/Spark ownership, invalid input, idempotency, concurrent-run reservation and failure accounting.
- Typed NBA/NFL tools retain original source timestamps and kickoff/archive boundaries; missing data is unavailable, not zero or model invention.
- Saved conversation reload, new chat, customization save/reload, usage after success/failure, stop/retry, network error recovery.
- Desktop and 390x844 phone, light/dark; keyboard focus/Escape, composer visibility, scroll containment and reduced motion.
- Production/provider checks are recorded separately from credential-free UI review.

## After-build anti-slop audit

Direction read before implementation: retain the existing SlipSurge system and owner-provided character; research and source evidence lead, with no replacement brand. After-mode audit dials formalize that direction: ENERGY 2 (friendly mascot, quiet data), RHYTHM 2 (conversation plus compact evidence), MOTION 1 (short entry and purposeful status; idle motion has a pause control and respects reduced motion).

- Identity: owner-supplied VOLT silhouette, customizable body/jersey/number, existing SlipSurge palette and real source portraits. No generated brand assets.
- Hierarchy: conversation first; history, Spark controls and internal usage are separate views. Source cards are evidence, not decorative metrics.
- Depth: one panel shadow separates it from the board; nested messages and evidence use borders and existing surfaces. No layered glass, glow or background effects.
- Functional checks: Stop resubmission corrected and regression tested; focus explicitly returns to the mascot, and auto-follow scrolls only the conversation rather than the research page.
- Resilience: 390px mobile, short viewport, desktop and both existing themes reviewed. Loading/errors/aborted runs remain visible. Physical phone keyboard remains a separate verification limit.
- Privacy: fresh database admin/MFA checks on every API, service-only pilot tables/RPC, owner constraints and no paid paths. Local fixtures remain visibly labelled and isolated by the existing review build guard.

## Owner correction, 11 December 2026

Use Opus 5.5 with medium effort internally. Do not expose the model, effort or private-pilot implementation labels in ordinary product views. The supplied Court moneyline screenshot is the concrete card target: reuse its real component, team/book assets, price movement and public bets/money measures. Player cards use real portraits, recorded picks, separate team/category changes, actual book quotes and expandable other-market research. Timestamps and source receipts belong behind Details; remove record-count captions and explanatory footer prose. This rule is saved in hub/AGENTS.md and in VOLT's response instructions. Do not repeat card tables in the answer; default to two concise sentences.

Memory: each owned Spark has an editable research-preference field. Current chat context is bounded to twelve completed turns; a read-only owner-scoped recall tool retrieves older completed conversations. Preferences and recalled answers are not fresh price evidence. The research lens separates picks, team/category share, same-contract odds movement and genuine teammate crossings. Existing flagged players are retained when their metrics change; no predictive performance or manipulation claim is implied.

Card provenance is server-created, not model-generated HTML. A saved answer retains its original observations; only a new research request reads newer pregame records. Private access and paid-credit-off constraints remain unchanged.

## Security release, 11 December 2026

- [x] Fresh MFA assurance for cookie admin actions and privileged uploads; unavailable assurance fails closed.
- [x] Private chat, post and story images use a private bucket with current content permissions checked at read time.
- [x] Raster decoding, MIME checks, decoded-size limits, safe re-encoding and direct-storage write restrictions.
- [x] Preserve legitimate forwarding, public avatars and animated images.
- [x] Desktop/phone browser checks in light/dark for attachment recovery and admin repair controls. File chooser automation stalled; upload APIs verified independently.
- [x] Production build and guarded migration receipt verified; all 100 existing images moved with SHA-256 verification. All 100 old public links denied; guest-visible NBA/NFL artwork still loads; content privacy fingerprint unchanged.
- [ ] Real Whop sandbox top-ups, monthly plans, renewal, cancellation, refunds and recovery. Billing work stays separate in draft PR 173.
- [ ] Before member launch: implement and verify the owner-requested included $10 monthly allowance tied to active paid membership. No blanket credit grant.
- [x] VOLT stays admin-only; public purchases remain off.
