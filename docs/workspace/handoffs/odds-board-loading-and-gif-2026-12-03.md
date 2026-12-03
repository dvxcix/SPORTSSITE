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
