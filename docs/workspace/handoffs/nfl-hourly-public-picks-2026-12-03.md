# NFL hourly public-pick capture repair

Owner requested real hourly NFL game-day picks and populated share comparisons.
Branch codex/nfl-hourly-public-picks-20261203 from verified main c565441e.
Original checkout's21 unrelated edits and other untracked diagnostics preserved.

Immediate existing cloud control refreshed KC–Rams (2026_13_KC_LA):26 markets
at17:06:34.877Z. Actual member card now shows opening/latest team and category
shares with nonzero real movement. Original02:26:02.593Z history retained.

The old hourly cron was blocked by a two-checkpoint launch policy. New public
hourly slots/unique reservations/checks every5minutes drain larger slates in
bounded groups. No post-kickoff imports or invented earlier observations.
Review only the individual private admission compatibility repair under
hub/docs/operations/repair-nfl-public-hourly-admission-20261203.sql; do not
replay historical migrations. No new role grants, financial or secret changes.

See hub/docs/operations/nfl-hourly-public-picks-2026-12-03.txt for live receipt,
focused tests, explicit baseline test-fixture failures and release completion.
