# VOLT cost, quality and credit review

11 December 2026. Private administrator/MFA pilot only. Paid credits, public
access and automatic agents remain OFF. This supersedes the uncached arithmetic
scenarios in [the original usage baseline](volt-usage-planning-20261211.md).

## What changed

Simple exact game-line questions and the current-game Game lines, Team share
losses and Category share gains shortcuts now use the same guarded NBA/NFL
readers directly, attach the actual interactive cards and make no Claude call.
They retain the original date, bookmaker, market and earliest-start archive
boundaries. Unsupported or ambiguous wording falls through to research rather
than guessing. This is a deliberately bounded path, not a universal natural
language query engine. Public source reads already use the site's shared cache;
this change adds no duplicate collector or separate odds cache.

Opus medium remains the default for comparisons and unknown/deep research.
Only exact definition questions route to Sonnet. Haiku was evaluated but has
not been promoted to general research. Tools calculate research measures;
models interpret the returned facts, rather than recalculate shares or make
up crossings. The negative NFL crossing fixture verifies an empty result stays
empty, and QB passing touchdowns remain separate from personal ATD.

The provider receives a stable one-hour system/tool cache prefix and a
five-minute private conversation prefix. Fresh observations still come from
tools. Cached input is reusable computation, not a stale answer served in place
of a new database read. Private conversations are never a shared public answer
cache. Presentation-only images/logos are removed from model input, while the
original clickable cards and every research number, null, warning and source
clock remain intact.

The existing twelve-turn/24,000-character conversation budget is retained.
Older player/game references and bounded earlier questions survive beyond that
window; owner-only recall finds saved conversations and requires new tool reads
before fresh numerical claims. This changes memory handling, not model weights.

## Actual provider evaluation

Run through the protected preview and real Claude API, sequentially using the
existing owner reservation/usage ledger. No keys were copied to the laptop.
Six fixed scenarios per model: NBA and NFL moneyline/splits, NBA public player
shares, a forty-turn conversation, its warm follow-up, and detailed NFL
receiving-yard/category/crossing research. Two additional native moneyline
requests verified zero model tokens and zero model cost.

| Route | Checked cases | Provider total | Mean per case |
| --- | ---: | ---: | ---: |
| Uncached Opus baseline | 6 | $0.259580 | $0.043263 |
| Cached Opus + compact facts | 6 | $0.167224 | $0.027871 |
| Cached Sonnet candidate | 6 | $0.076013 | $0.012669 |
| Cached Haiku candidate | 6 | $0.006086 | $0.001014 |
| Native database cards | 2 | $0 | $0 |

All 26 checked comparisons passed the reviewed source checks. Four earlier NFL
format trials returned correct numerical share losses when the grader expected
booleans; these original trials and their $0.093866 cost were retained, then
the explicitly typed prompt was tested once on each model. There were 30 actual
provider/native runs, not 30 original schema passes. Total evaluation spend,
including those format trials: $0.602769.

The first matrix also exposed grader defects: whole-percent UI labels were
compared with precise frozen-source percentages, a player/team suffix was
rejected, and a memory-only follow-up incorrectly required a new source card.
Read-only inspection confirmed exact stored values. Original outputs, grades
and receipts remain unchanged; `scripts/volt-evaluation-report.mts` produces
the separate reviewed report with the input SHA-256. No answer was rewritten
to obtain a pass.

Cached Opus cost 35.6% less across these six cases. The warm long-chat follow-up
used the same 9,001 input tokens: $0.038384 uncached versus $0.009105 cached,
with 7,970 cache-read tokens, a 76.3% reduction. These are measured samples,
not a blanket saving or accuracy guarantee. Cache writes cost money; cold
traffic, expired prefixes, different tools and longer reasoning change costs.
The detailed NFL Haiku run was cheaper but slower than Opus because it made
another tool turn. Cheap does not automatically mean fast or equivalent.

The detailed NFL check retained Justin Jefferson's 1,686 → 8,909 picks, both
share-loss directions, `anytime_td` as the largest other-category gain, an
empty confirmed-crossing list and `passingTdCountsForAtd: false` on all models.
Broader positive crossings, full-slate exhaustive work and unusual missing
archives still need a larger research evaluation before cheaper routing.

The final normal-UI smoke check also verified a two-sentence Sonnet definition
at $0.002146 (3,087 total input, including 2,625 reads and 458 five-minute
writes; 73 output tokens). A normal native NFL card recorded model `none`,
zero input/output and $0. These are separate smoke receipts, not additions to
the fixed comparison matrix above.

## What a realistic monthly bill could mean

The previous $73,792 figure assumed every one of 7,000 members asked five
uncached Opus questions every day, using five initial samples. It was never a
forecast of actual member activity. Existing data display does not need an
expensive agent run for each visitor.

Using the measured cached-Opus mean above, five interactions/day and thirty
days, with **80% database-only interactions and 20% model research**:

| Daily active users | Monthly interactions | Monthly model requests | Provider estimate |
| --- | ---: | ---: | ---: |
| 1,000 | 150,000 | 30,000 | $836 |
| 7,000 | 1,050,000 | 210,000 | $5,853 |

The 80/20 split is an assumption, not measured production adoption. At 7,000
daily users, a 50% model mix would be about $14,632; 100% about $29,264 at this
case cost. Larger research tasks or failure/retry overhead can exceed these
means. Database-only means zero **model** cost: database, storage, hosting,
egress, licensed sports feeds and support still cost money. Competitors' private
invoices are unknown and were not used as evidence.

## Proposed credits, not enabled

Recommend a single owner wallet shared across Sparks and chats. Define one
credit as a $0.001 provider-cost allowance, settle known usage rounded up and
publish a versioned rate. Database views use zero AI credits under normal
member access/rate limits. Reserve an explicit task budget before model work;
long/tool-heavy requests must not silently exceed the quoted allowance.

| Proposal | Credits | Maximum provider allowance | Model-only margin at full use |
| --- | ---: | ---: | ---: |
| $12/month | 2,000 | $2 | 83.3% |
| $24/month | 5,000 | $5 | 79.2% |
| $6 top-up | 1,000 | $1 | 83.3% |

Examples from this evaluation: native game card 0 credits; warm Opus follow-up
10 credits; detailed cached-Opus NFL comparison 30; the Sonnet candidate for
that comparison 15; Haiku candidate 3. Those candidate results do not authorize
general model downgrades. Credits price work, not one message or one Spark.

These are reviewable package proposals, not checkout prices or profit margins.
Subtract actual Whop/payment fees, variable infrastructure/support and taxes;
no new 10% platform fee is assumed. Thousands of active users cannot spend
unlimited unpurchased credits. Multiple idle Sparks incur no model usage, while
every automatic run would spend from the same controlled wallet.

Before selling: immutable credit/payment ledger, idempotent reservation and
settlement, refund/expiry/renewal policy, invoice reconciliation, app-wide spend
and concurrency limits, broader quality/load evaluation and task-level cost
quotes. The current $1 reservation is a conservative pilot guard, not a proven
upper bound for every six-turn long-chat Opus task. Background agents remain
off. Latency-tolerant batch work may be evaluated separately; it is not used
for interactive pregame data here.

At scale, deduplicate public saved research artifacts by source version while
retaining immutable observation clocks and private ownership. Full cards are
still stored per pilot receipt; no new shared private-answer cache or durable
artifact schema was added in this release.

## Ledger, access and validation

Owner-approved migration `20261211121713_volt_efficiency_accounting` applied
once; local source `20261211121322_volt_efficiency_accounting.sql`. DO NOT
REPLAY. It adds bounded cache/model accounting, preserving old receipts and
costs. RLS stays on; anonymous/member roles have no table or reservation-RPC
access; the reservation RPC remains security invoker. Security advisor's only
VOLT findings are informational RLS-without-policy entries for the deliberately
service-only tables. Unrelated existing advisor warnings were not changed.

Every turn records actual model, fresh input, cache reads, five-minute and
one-hour writes, output, cost estimate and billing completeness. Cumulative
streaming usage is not added twice. Incomplete final provider usage cannot be
reported as a free successful run; it keeps its reservation for reconciliation.

69 focused tests pass, including PostgreSQL privilege/ownership/budget/recovery,
native routing, accounting, streaming/cancellation, saved context, source cutoffs,
source overview adapters, modal focus and mobile keyboard behavior. Full
TypeScript, scoped lint, optimized preview build and browser evidence are
recorded in the final handoff. This is not a new whole-site certification; four
old teaser assertions still refer to the unchanged retired UtilityDock mount.

Official references reviewed: [Messages API](https://platform.claude.com/docs/en/api/messages),
[prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching),
[pricing](https://platform.claude.com/docs/en/about-claude/pricing),
[context windows](https://platform.claude.com/docs/en/build-with-claude/context-windows),
[streaming](https://platform.claude.com/docs/en/build-with-claude/streaming)
and the linked model, tool, effort, token-counting and compaction guidance.
Provider estimates remain distinct from final invoices and member charges.
