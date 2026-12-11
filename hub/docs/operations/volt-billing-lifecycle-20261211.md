# Private VOLT billing lifecycle verification

Latest continuation: [actual sandbox receipts, repairs and pending genuine renewal tests](volt-billing-sandbox-20261211.md). The earlier identity/terms blockers below are historical and resolved.119 focused checks, real top-up/monthly/decline/3DS/cancellation/refund/recovery tests and the local responsive build pass. Genuine renewal and failed-renewal recovery remain pending the provider clock; final verification is scheduled for01:07Europe/Berlin on December12. Keep the draft and launch gates closed.

## December 11 continuation: included Ultimate allowance

Current work: `codex/volt-billing-complete`, based on refreshed main and the saved billing branch. Still private, not provider-certified and not released. The owner confirmed **paid Ultimate only** and **$10 of retail VOLT credits**, not underlying provider spending. Historical Advanced plans do not qualify. No production grants, payments, schema changes or launch-gate changes were made in this continuation.

- Separate included allocation, extra monthly plan and persistent purchased top-ups. The meter combines monthly balances; the base membership allowance never exposes a VOLT-plan cancellation control.
- Included allocation is 1,667 whole credits, rounding the fractional credit up. Its monthly anniversary is stable across upgrades and annual billing. January 31, short months and session time zones are tested. Paid coverage caps expiry; no entire annual allocation is granted at once.
- Canonical business, plan, product, linked membership, paid amount, quantity, ownership and current paid period are checked before the service-only database grant. Trials, free/Advanced access, creator subscriptions, manual charges, prorations, pending payments and conflicting identities cannot grant the allowance.
- One account/month grant survives duplicate receipts and additional subscriptions without refilling spent usage. Receipt-to-bucket history preserves refund ownership across upgrades. Confirmed full refunds revoke unused included credits; previously spent/refund-uncertain accounts require billing review. Purchased top-ups remain separate.
- Bounded read-only payment recovery uses the same canonical verifier and idempotent grant. Missed canonical refunds are reconciled. It never retries a charge or invents a billing period.
- Fixed checkout status selecting the nonexistent `revoked_at` column. A PostgreSQL-backed endpoint test now covers awaiting, fulfilled, refunded, foreign-owner, admin and purchases-off behavior against the actual schema.
- Fixed billing modals opening at the top-left without a backdrop/placement class. Both checkout and plan management now use the same centered responsive billing backdrop above the chat.

### Current verification

- 91 focused billing/account/access/budget/profile/efficiency/modal checks pass.
- 80 Whop compatibility checks pass, preserving legacy membership/cancellation behavior and the disabled allowance boundary.
- 3 shared light/dark contrast checks, final full TypeScript/scoped ESLint and optimized credential-free private review build pass.278 static pages generated; this is a private build, not a production release.
- ChatGPT in-app browser, local illustrative fixtures: 1440x900 desktop and390x844 phone, light/dark; separate balances, tabs, disabled purchases, plan loading, recovery, cancellation, retained top-ups, Escape and focus navigation. Phone billing dialog366px wide with no horizontal overflow and44px controls. Screenshots are local `outputs/volt-billing-20261211/`, outside Git. One development HMR stylesheet-removal error was observed during source edits; do not describe that session as error-free.
- Proposed migration `20261211184731_volt_membership_allowance.sql` is tested locally and **not applied**. It grants no public table/function access and creates no balance. `VOLT_MEMBERSHIP_ALLOWANCE_ENABLED=false`, `VOLT_PAID_CREDITS=false`, admin admission unchanged.

### Provider blocker and remaining tests

Owner completed Whop identity verification and returned browser control. The approved sandbox-only key was created with January10 expiry and is held only in the temporary CLI process's memory, not files, command arguments, logs or Git. Do not create a duplicate key. The isolated hidden sandbox catalog now has the intended $6 top-up, $12 Plus and $24 Pro offers; monthly initial setup charges are zero, quantities are fixed at one and stock is bounded. An owned top-up checkout is prepared in ChatGPT's browser but has not been submitted.

A pinned `2026-12-09-2` sandbox webhook delivered an authentic `payment.succeeded` sample to an isolated in-memory PostgreSQL-compatible ledger running the actual VOLT handler. The existing raw UTF-8 verifier accepted the new `ws_` secret unchanged. The generic sample was acknowledged200 and granted zero credits. This proves signature compatibility, not a successful paid transaction. The first QA-only receiver incorrectly required an envelope account field absent from the sample; that receiver-only check was corrected. Canonical payment/business ownership verification remains in the real handler.

While confirmation is pending, the disposable sandbox webhook is disabled and the temporary receiver/tunnel are stopped. Production webhooks, balances and gates were untouched. Resume only this named sandbox webhook and seed the isolated owned checkout before submitting a payment.

Checkout submission is waiting on the pending owner confirmation to accept Whop's Buyer Terms and SlipSurge Sandbox checkout terms. Browser policy requires confirmation at the action itself. The prepared $6 top-up displays $7.14 including simulated tax, paid with Whop's official test card and no real money. No sandbox payment, credit grant, renewal, cancellation or refund has occurred yet. Test success, decline,3DS, initial monthly payment, actual recurring renewal, cancellation, full/partial refund, missed/duplicate webhook delivery, hosted return and card/payment recovery against the isolated sandbox ledger after that confirmation. Local contract tests and signed samples are not a substitute for those transactions.

Official schemas expose no test-clock/simulation endpoint. Membership date edits require a date after today UTC; do not label a one-time saved-card charge as a successful recurring renewal. Determine the provider-supported renewal test or observe its actual renewal before certification. Public purchase/allowance activation remains off until the complete matrix passes.

Protected Git preview4b5b2075 is READY (`dpl_BoQEJKHaqSeS3TmBAYWwW9q7M75y`); PR173 remains draft. Current main41a312dd/security releases are preserved. Anonymous production VOLT, admin usage and checkout requests returned401; final live database read:0 purchases,0 buckets,0 enabled offers, allowance schema unapplied. No public activation or production release was performed.

Status: work in progress on codex/volt-billing-security-audit, based on main f7a0b0256. Administrator/MFA access and hard-disabled public/paid purchases remain unchanged. No production schema, catalog activation, customer charge, refund or cancellation was performed.

## Implemented repairs

- Current Whop checkout configurations use an expanded variant reference. Verify scalar/expanded references consistently and reject conflicts.
- Preserve the original checkout UUID across retry/hosted return, recover only canonical paid receipts owned by that session, and grant through the same payment-idempotent ledger operation.
- A checkout in progress is discoverable in the owned account, with Continue checkout and Check payment actions. Never create a second monthly checkout because an earlier result is uncertain.
- Recover missed renewal receipts through an already verified owned membership; never use browser-supplied membership identity or retry a provider charge. Bound pagination, matching records and wall time, and report incomplete scans honestly.
- Renewals that lack repeated checkout metadata require the original verified local membership purchase; conflicting identities fail closed. No guessed historical paid period.
- Expired/past-due monthly allocation still has a management path. Canonical Whop manage_url is validated before returning it. Stopping renewal is verified, retryable and preserves the paid period and top-ups.
- Full refund status is distinct from fulfilled checkout. Extra line items, nonnumeric/negative quantities and manual/proration payments cannot silently allocate a full monthly allowance.
- Signed request timestamps must be fresh before webhook receipt/grant processing. Preserve the existing production-verified signature key encoding.
- Billing notices, recovery and renewal controls use existing SlipSurge surfaces, icons,44px targets, theme tokens and shared modals. No new generated assets.

## Test matrix

| Flow | Local evidence | Whop sandbox |
|---|---|---|
| Top-up | Server offer/identity/quantity/payment grant and replay checks pass | Pending sign-in/key/checkout |
| Monthly initial payment | Catalog, paid period and owned checkout binding pass | Pending |
| Renewal | Verified membership binding, period cutoff and missing metadata checks pass | Pending |
| Cancellation | Owned identity, end-of-period PATCH, repeat and outage checks pass | Pending |
| Refund | PostgreSQL-compatible ledger revocation/replay/spent-credit hold checks pass | Pending |
| Payment recovery | Hosted return, cursor pagination, no-charge reconciliation and missed-renewal tests pass | Pending |
| UI | Actual React interaction and malicious HTML regressions pass | Browser/desktop/mobile Light/Dark review pending user return |

Focused suite:118 passing. Existing Whop compatibility suite:75 passing, including stale/future signed requests denied before writes. These are contract/component and PostgreSQL-compatible embedded database tests, not actual Whop transaction certification or multi-worker production load evidence. The prior private member release's screenshots do not certify these newly added billing states.

## Required next steps

Whop sandbox has separate account, API key, products and webhook signing secret; none is configured in Vercel. Owner browser handed over at sandbox.whop.com/dashboard/developer sign-in. Complete authentication and return control, then prepare an isolated sandbox test ledger/endpoint, register its pinned webhook, and run test-card success, decline,3DS, renewal, cancellation, refund, repeat delivery and hosted-return/missed-webhook recovery. No real card or production sale is needed for sandbox tests. Verify normal/reduced motion and 1440px desktop and390px phone Light/Dark billing states before release. Public/paid activation remains a separate explicit decision after every required test passes.

Official references: [Whop sandbox](https://docs.whop.com/developer/guides/sandbox), [Whop webhooks](https://docs.whop.com/developer/guides/webhooks), [current schemas](https://api.whop.com/api/v1/openapi.json). The schema index and live SDK/CLI metadata were read during this task.

The requested14-area security audit is held in ignored local outputs because this repository is public. It distinguishes confirmed findings, branch fixes, no finding in reviewed paths, residual model risk and provider-configuration verification gaps. No detailed unpatched findings or secrets are published here.
