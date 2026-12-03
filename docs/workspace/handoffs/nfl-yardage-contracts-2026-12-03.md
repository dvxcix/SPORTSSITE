# NFL yardage contract and milestone allocation repair

Branch `codex/nfl-market-ladder-anchor-20261203`, based on verified main
`4b889f4f88528edc2af5b9253e484c530d7aeac2`. Production release authorized by
the ongoing NFL correction request. Original dirty checkout preserved.

Provider simultaneously labelled20.5 and63.5 balanced FanDuel lines as Kyren
receiving yards. The old allocation also mixed O/U and milestone families,
leaving its main allocation invisible and emphasizing a high-rung tail.

Shared corrections isolate exact market/book/contract family, conserve totals,
withhold contradicted O/U contracts without guessing a new label, and handle
explicit combined-yardage abbreviations. Original archives/clocks unchanged.
Candidate v16 / view v14 prevent old inferred allocations surviving rollout.

78 focused checks, five public-label checks,135 source checks, types/lint pass.
Legacy freeze24 failures confirmed unchanged against main. Old standalone
browser fixture lacks Chromium; old public-capture fixture lacks a module stub.
No migrations/jobs/secret changes. PR145/main637377e8 is live at
`dpl_5BimPbFGQrzreL1RcB4s8XBqnqP8` READY. Actual member in-app browser shows
receiving25+ approximately511,70+ approximately3,851 total. Production v16
cache independently confirms those counts and all estimate flags. Receipt
branch `codex/nfl-market-ladder-anchor-20261203-receipt`. Details recorded in
`hub/docs/operations/nfl-yardage-contracts-2026-12-03.txt`.
