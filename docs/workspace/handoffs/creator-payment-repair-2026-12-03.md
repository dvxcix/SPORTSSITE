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

No credentials, prices, fees, publication, charges, payouts, roles or jobs changed
for QA. No customer impersonation. A real KYC submission or card transaction
was not performed. Failed customer drafts stay saved for their owners to resume.

Released PR141, canonical main93032a2483ed323709bfdf603e5dd949244c33d7,
production dpl_GW1yESGmFx3LaEFye9e4mqT9X4Tg READY and domain aliases assigned.
The owner's existing $20/30-day draft was resumed successfully in live Studio;
Whop confirms real product/checkout creation200 at Dec3 09:30:42UTC. It remains
a draft with checkout disabled and no new member community, publication or charge.
Actual community editor selects that exact membership. Other customer drafts
were left unchanged. See the operations receipt for the complete evidence/limits.
