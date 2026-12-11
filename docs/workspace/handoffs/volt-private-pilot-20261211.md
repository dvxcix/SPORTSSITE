# VOLT production pilot handoff

Production: https://www.slipsurge.com. PR170 merged as 76f1aa42d. Corrective runtime
source ad4bd3f752945b4509b2b51cd640230518b6171b; deployment
dpl_BxpWZzLLxniK2Lw3Gt5txh2wvBE1 READY. Canonical source is GitHub main.
Task branch: codex/volt-private-pilot. The original dirty checkout is preserved.

Read hub/docs/operations/volt-private-pilot-20261211.txt for scope, release proof,
applied migration names and limits. Read hub/docs/operations/volt-usage-planning-20261211.md
for measured costs, monthly scenarios and future credit design. The latest copy
rule is in hub/AGENTS.md: keep implementation labels and explanatory footers out
of product views; provenance goes behind Details.

The owner explicitly approved production publication after verification. VOLT
remains administrator-only; paid credits and public/member rollout are OFF.
Preserve fresh admin/MFA gates, owner-scoped storage, original source clocks,
pregame/archive boundaries and existing pilot spend/concurrency limits. The two
pilot migrations are already applied; do not replay them. Anthropic secrets
are in Vercel Production and branch-scoped Preview, never in source.

57 focused checks, full TypeScript, scoped lint and optimized deployments pass.
Actual production Claude/card controls, saved chats, usage, guest denial and
desktop/mobile Light/Dark were checked in the ChatGPT in-app browser. Local
production captures are in outputs/volt-private-pilot in the original task
workspace; screenshots/browser sessions are not Git data. No non-admin runs
exist; anon/authenticated have no pilot table/RPC access.

Next: owner production testing, response concision/caveat consistency and UI
polish; representative quality/latency/cost evaluations, caching with complete
usage accounting, model-routing comparisons and a reviewed credit-wallet plan.
Saved Spark preferences/recall are memory, not model-weight training. Do not
enable public access, paid credits or scheduled agents without new approval.
Physical phone/native iOS certification and additional tool adapters remain
separate work. Old saved answers retain their original observations and prose.
