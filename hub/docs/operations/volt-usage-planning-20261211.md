# VOLT usage and pricing baseline

Follow-up: [measured database routing, caching, model comparison and proposed
credits](volt-efficiency-20261211.md). The original figures below are retained
as a labelled historical baseline; the follow-up supersedes their configuration
and future-cost assumptions. VOLT remains administrator-only and paid credits OFF.

11 December 2026. Planning only: administrator-only pilot, no purchased credits,
no public access, no autonomous scheduling and no model change authorized here.

## Measured pilot usage

Read-only production ledger snapshot before the production smoke request:

| Receipts | Runs | Input tokens | Output tokens | Estimated provider USD |
| --- | ---: | ---: | ---: | ---: |
| Completed Opus research | 5 | 71,153 | 3,339 | $0.351392 |
| Failed Opus research with known usage | 1 | 17,580 | 894 | $0.088200 |
| Earlier setup failures with no token usage | 3 | 0 | 0 | $0 |
| Total | 9 | 88,733 | 4,233 | $0.439592 |

Completed-run mean: $0.0702784 (7.03 cents); median $0.058520; observed
range $0.054536-$0.116056. Five samples cannot establish a dependable p95 or
an upper cost bound. Including the failed paid attempt, total cost divided by
completed answers was $0.0879184 (8.79 cents). No uncertain receipts in this
snapshot. The ledger records provider-token cost estimates, not the provider's
final invoice or a customer charge. USD $0.33 means 33 cents, not 0.33 cents.

## Thirty-day scenarios

These are arithmetic scenarios using the tiny uncached pilot sample, not a
sales forecast. Active users means users making requests on every stated day.
Provider cost excludes hosting, database/data licensing, observability,
payment processing, support, taxes, background jobs and margin.

| Daily active users | Answers per user/day | Answers/month | At completed-run mean | Including pilot failed-attempt overhead |
| --- | ---: | ---: | ---: | ---: |
| 1,000 | 5 | 150,000 | $10,542 | $13,188 |
| 7,000 | 5 | 1,050,000 | $73,792 | $92,314 |
| 7,000 | 10 | 2,100,000 | $147,585 | $184,629 |
| 7,000 | 30 | 6,300,000 | $442,754 | $553,886 |

Formula: daily active users x answers per user/day x days x cost per answer.
Owning multiple Sparks or saved chats does not itself call Claude. Their
requests, retries and every automatic run do. Long context, large tool results,
additional model turns and generated/thinking tokens affect cost. The current
pilot has no background agents. Model calls within a single tool loop all count
toward that run's receipt.

## Provider pricing checked

Official Claude pricing, checked 11 December 2026:

| Model | Input USD / million tokens | Output USD / million tokens |
| --- | ---: | ---: |
| Opus 5.5, current pilot | $4 | $20 |
| Sonnet 5.5, candidate for evaluation only | $2 | $10 |
| Haiku 5.5, short-prompt routing/extraction candidate only | $0.10 | $0.50 |

Haiku's listed low rates apply to prompts up to 100,000 tokens; its larger-prompt
rate is different. Cheaper prices do not establish equal research accuracy or
equal token consumption. Keep Opus medium in the pilot until side-by-side
quality/latency/cost evaluations justify routing changes.

Opus prompt caching: 5-minute writes $5, 1-hour writes $8, reads $0.20 per
million tokens. A hit makes only the eligible reused input cheaper; it does not
discount output or all fresh game data. Savings must be measured from actual
cache creation/read usage. No explicit prompt caching is configured in this
release. Before adding it, extend ledger accounting/tests for all cache token
categories and retention durations; do not treat cache tokens as free.

Sources: [pricing](https://platform.claude.com/docs/en/about-claude/pricing),
[Opus behavior and pricing](https://platform.claude.com/docs/en/models/opus-5-5/whats-new-opus-5-5),
[prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).

## Work before selling credits

1. Build an owner-reviewed evaluation set from real NBA/NFL tasks: simple
   moneyline cards, one-player comparisons, full-game market research,
   crossings, missing archives, long chats, cancellation and repeated tool use.
   Score source accuracy, retained flagged players, unsupported claims, latency,
   tool/model calls and full provider cost. Include failure and heavy-user tails.
2. Measure stable system/tool prompt caching, smaller tool payloads and chat
   compaction with durable recall. Preserve source clocks and archive boundaries.
   Benchmark cheaper routing against the same tests before changing models.
3. Keep a single owner credit wallet across Sparks/chats, with an immutable
   auditable ledger and versioned cost-to-credit rates. Reserve before work,
   settle known actual usage, release unused reservations and retain conservative
   reservations when provider usage is unknown. Make request/webhook settlement
   idempotent and safe under concurrent requests. Keep payment receipts separate
   from estimated provider costs. Failed customer requests need an explicit
   refund policy even when the provider billed SlipSurge.
4. Define included monthly allowances, spend limits, low-balance behavior,
   renewal/expiry/refunds and top-ups. Automatic agents need separate opt-in,
   frequency and execution budgets; they spend from the same controlled pool.
   No unlimited or unbounded background usage. Add app-wide emergency spend and
   concurrency controls before public rollout.
5. Price against total variable cost and a chosen contribution margin. A rough
   floor is (provider + variable infrastructure/support + fixed transaction fee)
   / (1 - target margin - percentage processing fee). For illustration, 100
   answers at the pilot failure-adjusted estimate cost $8.79 in model usage
   alone; a 70% model-only margin needs $29.31 revenue before other costs.
   This is not a proposed package price. Validate real usage first.
6. Design credits and usage in SlipSurge's existing panel/settings language:
   clear allowance, current balance and confirmation of chargeable automation.
   Keep model/version/effort names and implementation captions out of ordinary
   product views. Improve card hierarchy, reading width, composer and source
   navigation using actual member tasks, mobile/desktop and both themes.

## Memory and training

Spark preferences, saved chats and owner-scoped retrieval currently customize
behavior without training Claude's model weights. Improving tools, research
instructions and evaluated memory is the next step. A separate fine-tuning or
distillation decision would require evidence of a benefit, provider capability
review, data permissions and its own authorization; it is not part of this
release. Private member/creator research is not a shared training corpus.

Production verification checkpoint: 12 total receipts, eight completed, no
uncertain usage; 124,387 input / 7,295 output tokens, 20 tool calls and estimated
provider total $0.643448. Completed-request mean $0.069406. The final smoke
request completed with two tools, 12,637 input / 616 output tokens and cost
$0.062868. The earlier scenario table deliberately retains its labelled original
five-answer sample so its arithmetic remains reproducible.

Pilot controls remain unchanged: authoritative admin/MFA access, service-only
storage, one active run per owner, bounded tools/context, 100 requests and $10
estimated-or-reserved provider usage per administrator per UTC day. Paid credits
remain hard-disabled. These internal guards are not customer allowances.
