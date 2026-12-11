# VOLT member experience

Status: private implementation; administrator/MFA access only. Paid credits are
hard-disabled. This does not authorize public access, purchases or recurring
charges. Draft commercial offers are not a public price announcement.

## Member and administrator separation

The conversation/bootstrap APIs return owned chats, Spark preferences and a
member allowance. They no longer return provider dollars or token accounting.
`/settings/volt` uses the same allowance component as the chat. The percentage
is remaining monthly credits divided by the actual monthly grant; an account
without an allocation shows no active plan, never an invented percentage.
Top-ups and pending reservations are separate. One wallet serves all Sparks.

`/admin/volt` alone reports per-member provider estimates, request counts,
remaining credits, top-up purchases, pilot caps, uncertain receipts, billing
holds and provider-profile connection. Costs remain estimates, not invoices.
Provider profile IDs are visible only to administrators under disclosure.
No prompts or private answers are included in the administrative aggregation.

The active Spark, appearance, jersey, number, memory and motion preference are
owner-scoped. The floating launcher and conversation use the same active Spark.
Thinking, reading, writing, success and error states use character poses; status
text is available to screen readers without a visible generic activity caption.
Animation can be paused and respects reduced-motion CSS.

## Credits and draft offers

| Offer | Credits | Price | Per-credit discount vs top-up |
|---|---:|---:|---:|
| VOLT Plus | 2,500 / 30 days | $12 | 20% |
| VOLT Pro | 6,000 / 30 days | $24 | 33% rounded |
| Top-up | 1,000 | $6 | Base rate |

When explicitly enabled in a later release, one credit represents up to $0.001
of confirmed provider usage, rounded up per completed request. Native database
cards use zero model credits. Failed answers return their known reservation;
unknown provider outcomes retain it for reconciliation. Monthly credits are
spent before top-ups; unused monthly credits expire at the actual paid period
end, while top-ups have no expiry. No wallet allocation is granted by this
migration. Pilot usage continues under its existing 100-request/$10-per-UTC-day
internal admission guard, without deducting or selling member credits.

At full redemption, these draft prices leave model-only gross margins of
79.2%, 75% and 83.3%, respectively. These exclude Whop/payment fees, taxes,
infrastructure, feeds, support, failed-request costs and refunds. Revisit after
real pilot demand and invoice reconciliation. No financial forecast is implied.

## Whop

Server-side provisioning pins current REST version `2026-12-09-2`. It creates
one hidden product and three hidden variants with zero stock, unlimited stock
off and local catalog enabled=false. Monthly initial_price=0, renewal_price
is the full listed amount: the first renewal must not be double-charged.
Creation uses durable operation IDs plus Whop idempotency keys; unknown outcomes
older than 23 hours require reconciliation, not blind duplicate creation.

The embedded checkout uses server-authored account, offer and checkout identity.
Browser completion never grants credits. A signed main-business webhook
re-fetches canonical payment/membership records and validates business, product,
variant, quantity, currency, amount, owner metadata and the actual paid period.
Grant and purchase persistence are atomic and payment IDs are unique.
An unresolved monthly checkout blocks a second potentially chargeable one.
Active/past-due provider memberships must be managed before starting another.
Renewals cannot recycle an old payment into the newest period. Full refunds
revoke unused allocation; partial/pending refunds, disputes and spent refunded
credits require account review. VOLT events never enter tier/creator grants.
In-flight receipts return a retryable response until processing finishes.

Stopping a monthly renewal uses an owned, canonically verified membership and
PATCH cancel_at_period_end=true. It preserves current paid time and top-ups;
the app verifies the provider result before acknowledging success.

Before public/paid activation: verify actual business credentials and zero-stock
offers, live payment/renewal/refund payloads and endpoint subscriptions, embedded
checkout plus hosted return recovery, missed-webhook reconciliation, concurrent
real PostgreSQL workers, plan changes and commercial terms. No real purchase,
renewal or refund has been executed by this implementation task yet. The local
90% allowance and example administrative data are clearly labelled fixtures.

## Claude customer attribution

Each member can have one persisted application user profile. The server sends
its opaque `anthropic-user-profile-id` on every model request plus a stable hash
in metadata.user_id. Names, emails and research preferences are not identity
metadata. This is customer attribution under SlipSurge's provider account,
not creation of separate personal Claude accounts. Native cards remain tracked
in SlipSurge even though no provider request occurs.

Profile creation is not provider-idempotent: a database compare-and-set permits
one attempt, reuses the saved profile and quarantines unknown outcomes. An
appropriate developer credential is required; permissions must be tested in the
private deployment before claiming a live provider connection.

## Database authorization and verification

Owner approved the private member-account migration in this chat. Applied once
as **20261211143014_volt_member_accounts**; tracked SQL source is
`supabase/migrations/20261211132011_volt_member_accounts.sql`.
Do not replay it or the three earlier VOLT migrations.

Postflight: all ten VOLT tables have RLS; anonymous/authenticated roles have no
SELECT access; all VOLT RPCs are invoker functions with no anonymous/member
EXECUTE grant. Three catalog offers remain disabled, with zero credit buckets.
The security advisor's RLS-without-policy entries are intentional for these
service-only tables. No sports imports, archive captures, secret changes or
customer charges were run. Existing archive and earliest-start rules remain.

## Validation and release follow-up

Focused checks cover credit conservation, ownership/FKs, immutable ledger,
idempotent payment grants, reserves/settlement/unknown outcomes, expiry/refunds,
checkout serialization, admin aggregates, provider attribution/one-attempt
registration, scoped native cards, prompt caching, saved memory and history,
streaming/cancellation, source/archive boundaries, modal focus and mobile input.
Existing Whop tier/add-on compatibility suite: 74 passing checks.

ChatGPT in-app browser, local illustrative data: 1440x900 desktop and 390x844
phone, Light/Dark usage layout, monthly/top-up tabs, saved custom active Spark
across reload, settings-to-chat personalization and reading pose checked.
This is browser evidence, not a physical-phone test or real payment certification.
Final deployment, live provider/Whop readiness, source hashes and remaining
limits are recorded in the release follow-up after the protected-preview check.

Protected preview follow-up: the real member settings and administrative report
load through the approved production schema. A color/number/motion change
persisted into the launcher across reload and was restored to the owner's
original appearance. The application Claude customer profile connected and a
profile-attributed definition request completed successfully. Whop provisioning
caught the current expanded account-reference response; the adapter now accepts
documented nested identities while rejecting conflicting scalar identities.
Its durable idempotency key is reused to recover the original hidden product.
No second product creation attempt with a new key is allowed.

References: [Claude user profiles](https://platform.claude.com/docs/en/manage-claude/user-profiles/attribute-requests),
[Whop idempotency](https://docs.whop.com/developer/api/idempotency),
[Whop payment retrieval](https://docs.whop.com/api-reference/payments/retrieve-payment),
[Whop membership retrieval](https://docs.whop.com/api-reference/memberships/retrieve-membership).
Official CLI 1.7.0 schema/help was inspected; no saved local Whop login exists.
Provisioning uses existing application-side credentials without pulling secrets.

Final private readiness: real Whop preparation verified all three hidden, zero-stock variants under one product. Database postflight:3 ready,0 enabled,0 credit buckets,0 purchases,1 connected application profile.107 focused checks and74 existing Whop compatibility checks pass; scoped lint passes. Latest optimized preview65c75283b was READY; final mobile pager fix is source-only CSS, verified in local Light/Dark. Audit014 and hashed browser evidence cover the member/admin separation. Actual payment, renewal, refund, hosted-return and missed-webhook recovery remain mandatory gates before any paid activation.

Production release verified: PR172 merged at46075eeb62324ab988c46e3e5abb1ab18dfbd3b9. Vercel dpl_8NFYnMMRj8NdWNR22TmgRyZLY2SB READY and assigned www.slipsurge.com. Actual signed-in settings/chat show private pilot, no allocation and purchases closed; /admin/volt shows real member reporting, Claude Connected, and all three offers Whop configured / Not for sale. Member bootstrap contains no provider dollar, token or model fields; paidCredits=false and checkoutEnabled=false. Anonymous GET account/preferences/admin/checkout and POST checkout all401 with private no-store headers. Live phone usage panel clientWidth=scrollWidth=373; actual admin/mobile and member panels reviewed in Light/Dark. Browser viewport reset and owner appearance restored. No real payment was performed.
