# Category-share filtering repair

Branch: `codex/public-share-comparison-20261205`, base main `2a1cad17`.
Reviewed source and checks are in this branch's release commit and associated
pull request. Main is canonical after the approved release; consult that PR
for exact production deployment and live verification details.

LeBron's recorded threes category share was 7/83 then 254/3157, displaying
8.4% -> 8.0%. A category-coverage mismatch nulled the movement while the UI
still showed the two percentages, excluding him from all direction filters.
The shared rule now returns the displayed observed decline (-0.39 pp), with a
visible Category mix changed note. NBA, NFL, First Basket and main-board cells
reuse it. Missing history gets its own Comparison unavailable filter; zero and
missing remain different. No database/job/secret/score/quote changes.

83 focused and 135 source checks pass; typecheck/scoped lint pass. Actual Next
UI reviewed in ChatGPT browser, phone/desktop light/dark, including all four
directions and opening/earlier baselines. Final live verification is in the PR.
See `hub/docs/operations/public-share-comparison-2026-12-05.txt` and anti-slop
audit012. Preserve the original checkout's unrelated work. UI concept work is
still paused for the owner's Photoshop sketches.
