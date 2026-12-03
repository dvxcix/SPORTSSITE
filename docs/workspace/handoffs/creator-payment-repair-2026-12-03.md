# Creator payment setup repair

Branch: `codex/creator-payment-repair-20261203`, based on verified main105f021c.
Canonical source and production receipt will be appended after release.

The live Whop log proved recurring checkout creation lacked product details.
The repair creates/recovers an exactly owned hidden product first, durably
links it, then creates a disabled checkout referencing it. Versioned request
identity avoids replaying the old cached400. Existing failed drafts resume at
their saved price. Private pricing intent also survives closing setup before
provider creation. Paid community URLs no longer collide with free spaces.

Checks:133 creator/payment/community/Elements/native route tests;135 production
source checks; TypeScript and scoped lint. Actual dialog in the in-app browser:
synthetic paid failure/retry/link failure/resume/publication, free publication
without payment calls, reload preserving $15.25/90days, desktop/mobile Light/Dark.

No production data, credentials, prices, fees, publication, charges, payouts,
roles or jobs mutated for QA. No customer impersonation. A real KYC submission
or card transaction was not performed. Failed customer drafts stay saved for
their owners to resume. See the focused operations receipt for evidence/limits.
