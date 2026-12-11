# Private VOLT billing lifecycle verification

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
