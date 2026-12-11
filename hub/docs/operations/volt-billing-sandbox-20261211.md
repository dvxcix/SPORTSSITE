# VOLT sandbox billing verification

Status: **real transactions tested; genuine renewal and failed-renewal recovery pending**. Do not mark the full billing matrix certified, merge the billing draft, apply its proposed migration or open purchases yet. Production is unchanged at main41a312dd: administrator/MFA access only, `VOLT_PAID_CREDITS=false`, `VOLT_MEMBERSHIP_ALLOWANCE_ENABLED=false`. The owner confirmed $10 retail credits monthly for paid Ultimate only; Advanced/free/creator memberships do not qualify.

## Verified provider flows

All transactions used the isolated SlipSurge Sandbox business and Whop's official test cards. No real money, production customer, production wallet or production webhook was changed. The actual VOLT payment handler and service-only migrations ran against a separate in-memory PostgreSQL-compatible ledger.

| Flow | Evidence |
| --- | --- |
| Top-up | Canonical $6 USD subtotal; signed payment granted exactly1,000 credits. Full refund revoked those1,000 unused credits without touching monthly credits. |
| Monthly initial payment | Plus granted2,500 credits; Pro granted6,000. Zero additional setup charges. |
| Decline and card recovery | Official declined card failed; retry through the same Pro checkout completed the real3D Secure challenge. Exactly one6,000-credit grant; the failed attempt granted nothing. |
| Duplicate delivery | Replaying the actual top-up delivery with both the original and a regenerated signed event ID did not create another grant. |
| Missed delivery/recovery | Actual canonical top-up and Plus receipts recovered through the bounded read-only application recovery code after restarting the isolated receiver. No charge retry or extra grant. Refunded top-up recovery returned `refunded:true` and did not restore its credits. |
| Cancellation | Real Plus and Pro cancellation set `cancel_at_period_end:true`; paid credits and top-ups remained. Pro was subsequently resumed only for the scheduled genuine renewal test. The paid base-membership fixture is canceled at period end. |
| Refund | Real partial Plus refund set a billing hold. Refunding its remainder revoked its unused monthly credits. The review hold was retained. |
| Included Ultimate allowance | A separate real paid sandbox base-membership receipt passed the canonical allowance verifier and granted1,667 separate included credits, the rounded-up $10 retail allowance. Replaying did not refill it. The fixture uses an explicit isolated Ultimate policy alias; production plan eligibility/ownership and denial of free, Advanced, creator and trial access remain covered separately by database/contract tests. This is not a production grant or a complete base-membership webhook launch certification. |

The official sandbox signed payloads accepted the existing raw UTF-8 verifier with a new `ws_` secret. Webhook payloads are pinned to2026-12-09-2. The CLI's REST version is2026-12-08-5, while the app explicitly requests2026-12-09-2; do not claim identical-version REST transport certification.

## Repairs found by testing

- Whop defaulted to adaptive currency conversion. Receipt verification correctly requires the configured USD amount, so an automatically converted checkout could have charged successfully without allocating credits. New drafts explicitly disable adaptive pricing, checkout verification rejects it, and preparation repairs only scope/price-verified zero-stock drafts. No production offers were mutated.
- Whop gives one-time top-ups membership IDs too. Account/plan readers now restrict membership selection to monthly offers, so a newer top-up cannot hide the existing plan or present a top-up as a monthly plan. A real PostgreSQL regression covers the ordering case and foreign ownership.
- The monthly meter now sums all unexpired paid plan buckets, including an externally created overlapping subscription, rather than displaying only the earliest bucket while `available` included them all. The change is in the still-unapplied allowance migration; it changes no grant, expiration or public permission.
- Four legacy tests still expected the global coming-soon teaser intentionally removed on main in PR88. They now test the current hidden navigation panel/authentication contract and independent Spark artwork IDs. The removed public teaser was not restored.

## Verification

-119 focused VOLT checks pass, including payments, ownership, idempotency, budgets, allowance anniversary/refund rules, access/MFA gates, saved state and UI interactions.
- Full TypeScript (including the final typed fixture), scoped lint and optimized credential-free private build pass;278 static pages generated.
- ChatGPT in-app browser, local illustrative fixtures:1440x900 desktop and390x844 phone, light/dark. Included/extra-plan/top-up balances remain separate, purchases are disabled, cancellation updates correctly and paid time/top-ups remain. Phone dialog366px wide with12px gutters,44px controls and no horizontal overflow. Actual paid transactions used Whop-hosted checkout; this does not certify the app's production embed.
- Final screenshots and sanitized receipt evidence are local ignored outputs, never credentials. The initial local database adapter returned Date objects unlike Supabase JSON; it was corrected to ISO strings before the real recovery checks. No application timestamp relaxation was made.

## Pending real clock tests

Whop returned400 for a two-minute-future billing date: **“The new billing date must be after today in UTC.”** No test-clock endpoint is documented. A one-time saved-card charge or sample webhook is not a recurring renewal.

- Successful Pro renewal: `mem_FhzXSzsjRYlvFV`, variant `plan_WI5Q6QCWJRMUQ`, next period end **2026-12-12 00:01UTC /01:01Europe/Berlin**.
- Saved-card failure trial: `mem_F78EvSJd00WfkH`, variant `plan_hmbrIS3OsuDoe`, official card ending0341, period end **00:02UTC /01:02Berlin**. Trial is not paid entitlement and granted no credits.
- One-off follow-up in this chat: **01:07Berlin, December12**, automation `958b2296-5ad6-4b80-8fa7-f54772cdc340`. Verify actual canonical receipts and exact ledger changes, perform hosted test-card recovery, replay safely, cancel further sandbox renewals and report the remaining gates honestly. If Whop is delayed or a manual browser step is required, report the concrete blocker. Keep launch flags off.

Only the named sandbox webhook/receiver and memory-only bridge remain for these tests. The refreshed sandbox key preserves its January10 expiry and approved17 scopes, including owner-approved `member:manage`; identity verification was completed by the owner. It lives only in the eight-hour local CLI process memory, until approximately05:29Berlin on December12. No plaintext key file, command argument, Git entry or log was created. The computer must remain available for the local follow-up. All five hidden test variants are zero-stock, unlimited-stock false and adaptive-pricing false, preventing additional purchases without stopping existing test renewals.

Operational handoff: `docs/workspace/handoffs/volt-billing-allowance-20261211.md`. Do not replay historical migrations, modify sports collectors/archives, use production credentials or enable public credits during the follow-up.

Sourcee3487ff5 is pushed to both task branches. PR173 remains open/draft and unmerged. Its protected Git preview `dpl_65de1oSTfSz3f1PGyMH8Zw8f8qRk` / `https://hub-qmsvfypne-slipsurge.vercel.app` is READY at that source commit; the task-branch preview is READY too. Final anonymous production reads for `/api/volt`, `/api/admin/volt` and owned-checkout status all returned401. The final screenshots include a separate DOM-confirmed light-theme desktop capture and phone usage view; phone light/dark dialog captures were also inspected. The one-off automation's stored rule/status and current-chat target were verified locally.
