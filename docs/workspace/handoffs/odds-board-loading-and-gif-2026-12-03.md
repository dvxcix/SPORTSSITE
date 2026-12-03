# Odds Board loading and approved GIF announcement

Task branch: codex/odds-board-latency-and-gif-20261203. Descends from verified
main53aea5cd through the approved announcement preview c5467081. Unrelated dirty
work in the original checkout and untracked diagnostics remain untouched.

Owner approved the sportsbook artwork/copy, requested GIF autoplay and urgent
NBA/NFL Odds Board speed repairs. The new JSON and guarded SQL reference GIF.
No historical migrations, collector replays, secrets or dismissal resets.

The NBA entry skips the selected matchup's full research load when opening the
slate Odds Board. Returning to research fetches that real game normally; tools,
game selection, matrix context, original timestamps and phase checks remain.
An existing tape no longer triggers another all-book BestBook availability read.

NFL opens the same NflOddsBoard directly, with the existing clock watcher and
shared tool navigation. The real game summary streams independently behind
Suspense. Matchup lenses/weather/touchdown feed cannot block the slate quotes.
The API reads the existing verified roster with an explicit empty extra-quote
scope, then fetches the exact selected book/market once. No availability/cutoff
checks, withdrawn quotes, supported-rung rules or public share semantics loosened.

Baseline actual in-app browser reload: NBA4977ms, NFL5054ms to quote readiness.
These are individual warm samples including navigation/hydration, not an SLA.
Production follow-up and release receipts belong in the operations note.

Completed: PR142/e16d3593 and PR143/2490d4be, functional deployment
dpl_rQZmETeQehTZ34KecGdkCx84KsxL READY. Individual warm follow-up loads:
NBA 2513 ms, NFL 3089 ms; DraftKings switch 1553 ms. Research navigation works.
All four artwork asset hashes match. Announcement published once at
2026-12-03T16:54:00.701523Z for all members. Real next-visit GIF alert appeared;
owner dismissal persisted and permanent What's new history retained the entry.
Earlier five entries and 2084 dismissals unchanged. No collector replay or
unrelated production mutation. The helper is stopped and live history is open.
See hub/docs/operations/odds-board-loading-and-gif-2026-12-03.txt for test evidence
and the explicit production phone-viewport verification limitation.
