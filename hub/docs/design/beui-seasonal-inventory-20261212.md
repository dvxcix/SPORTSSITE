# Seasonal research BEUI controls · 12 December 2026

This workstream owns only the five specified Dugout components and the odds-terminal, batter-cost, allstar, daily-recap, weather, synergy, the-public, slate, pitcher-report and contact folders, plus spray-charts, sports and leaderboard routes. MyPicksPanel, WatchlistPanel, ShareWatchlistModal, player components, public date fixes, shared global styles and rendered QA remain with their assigned owners. The main agent explicitly authorized the final five unit-harness repairs recorded below.

## Completed decisions

- 226 existing native button sites now use the shared Pressable adapter. It adds licensed press/reduced-motion feedback and assigns no type, default styling or dimensions. All existing attributes/handlers were byte-identical at the tag pass; no submit/default types were assigned.
- 35 native selects now use SelectField with their exact option/optgroup trees, values, names, refs, native events, required/disabled state and callbacks. The licensed AnimatedSelect remains backed by a genuine successful native field. Odds Terminal's three local type selectors now style the visible licensed trigger.
- 17 text/number inputs now use SiteInput with original values, min/max/step/blank semantics and native handlers. Four search/view fields received accessible names matching their existing placeholders.
- Two date inputs, two range scrubbers and three checkboxes retain native behavior and use named SlipSurge field classes. No textareas or file inputs existed in this scope.
- Native positioning exceptions are deliberate: the draggable custom-Matrix FAB retains fab.ref/handlers/style; the two Spray game-rail arrows retain their translateY(-50%) centering. Existing SVG/canvas/park/tooltip transforms, chart points and research geometry are untouched.
- Real sportsbook/team/player assets are retained. No replacement artwork, simulated research, fake series or new provider data was introduced.

## Research and operational boundaries

MLB hibernation was not activated or changed. Every research calculation, archive/cutoff and explicit Live choice remains in its existing path. No API, backend, library, schema, job, collector, secret or payment source was changed or executed. Source adoption does not substitute current data for archived observations. The main agent owns browser interaction and release.

AST evidence: **94 remote/query/auth expressions unchanged**, **1,819 non-rendering functions unchanged**, and **288 control sites have no attribute changes outside approved styling and added accessible names**. Twenty-five client modules retain their original first-statement use-client boundary, including the two files with leading comments whose import placement was corrected.

## Scoped verification

- **Full TypeScript PASS**: `npx tsc --noEmit --incremental false`, exit 0 after the final app/style changes and five harness repairs.
- **Final scoped selection: 105/105 PASS across 16 files**, no skips or failures. It covers actual SelectField native-event/FormData/disabled-group/required/reset/accessible-name behavior; column persistence and account switching; market movement and slate ranking; immutable MLB research, cutoff races and per-game doubleheaders; leaderboard eligibility/privacy/outcomes; player identity and foldable navigation; actual theme-aware brand artwork; neutral label contrast; and modal focus/keyboard/scroll behavior.
- All ten earlier failures were resolved with the main agent's explicit approval. Five stale Dugout/Slate Edge source checks now verify current semantic behavior; three pitcher/Public renderer failures use the actual exported SPORTSBOOKS array; two leaderboard bundles explicitly stub only the Next server-only marker. Research, access and privacy assertions remain intact. No production guard or server-only marker was removed.
- App lint baseline comparison remains **279 errors / 1 warning** unpruned, identical per-file rule/message counts against HEAD, with no added diagnostics. Existing suppression-aware CLI reports 137 legacy errors. The last TSX change (the named Batter Cost class) is lint-clean. This task did not refactor research types/effects to conceal existing diagnostics.
- Five modified harnesses have exactly the same per-file rule/message lint counts as HEAD: four clean; the pitcher-window harness retains its existing **37 errors / 0 warnings**. Newly added identity, dock, branding and contrast checks are lint-clean. Lint is not represented as a clean repository-wide result.
- All assigned TSX and targeted CSS parse; git diff --check PASS. No rendered-QA route, global styles, backend, research calculation or access library was edited in this workstream.

### Final harness corrections and added evidence

| Harness | Previous mismatch | Current evidence |
| --- | --- | --- |
| dugout-responsive-contract.test.mts | Removed duplicated mini-score row; relocated saved-tool host; hardened focus-restoration spelling | AST checks actual avatar/name/position/handedness/flags in wrapping detail row; runtime signed-in/out hidden/inert tool host with preserved children and reachable account actions; guarded connected opener restore with preventScroll; existing modal runtime suite retained |
| dugout-slate-edge-contract.test.mts | Legacy logo.png and fixed dark-only muted hex | Actual SlipSurgeLogo runtime JSX selects both existing theme SVG assets at compact/header sizes; both neutral roles resolve shared palette tokens with at least 4.5:1 contrast on the three base surfaces in both themes |
| mlb-pitcher-window-freeze.test.mts | Unknown-import fixture returned a function for SPORTSBOOKS | Harness imports the real exported array; every game/archive/no-fallback/boundary-retry assertion retained |
| leaderboard-page-privacy.test.mts | Unresolved server-only marker in unit bundler | Marker-only empty test stub; real leaderboard module, fresh eligibility/block filtering and cached order assertions retained |
| leaderboard-public-outcomes.test.mts | Unresolved server-only marker in unit bundler | Marker-only empty test stub; real module, public-only outcome math and non-product/premium/visibility assertions retained |

The contrast check exposed a real local light-theme issue: SlateEdgeOverlay's fixed --se-subtle gray now uses var(--text-3). The check covers base palette contrast; rendered gradients and all visual states remain subject to the main agent's browser verification.

Final command:

```text
node --import tsx --test scripts/beui-controls.test.mts scripts/dugout-column-prefs.test.mts scripts/dugout-column-save.test.mts scripts/dugout-column-state.test.mts scripts/dugout-responsive-contract.test.mts scripts/dugout-slate-edge-contract.test.mts scripts/matrix-market-movement.test.mts scripts/mlb-slate-edge-ranking.test.mts scripts/mlb-pregame-freeze.test.mts scripts/mlb-pitcher-window-freeze.test.mts scripts/weather-field-orientation.test.mts scripts/mlb-leaderboard-visibility.test.mts scripts/leaderboard-privacy.test.mts scripts/leaderboard-page-privacy.test.mts scripts/leaderboard-public-outcomes.test.mts scripts/modal-surface-keyboard.test.mts
```

App and test source is frozen for the main agent's final browser/build pass. Remaining edits in this workstream are evidence documentation only.

## Rendered findings corrected before source freeze

The main agent reported a four-layout sweep across 175 surfaces and supplied two concrete findings. Only the named controls were changed:

- Batter Cost FilterGroup chips (All, +, minus, 0, PWR only) now use BatterCostControls.module.css: at least 32px high/wide on desktop and 44px on narrow/coarse layouts. Numeric rows, color scaling, filter predicates and values are unchanged.
- Creator Store setup step buttons now have 44px hit areas with 28px inner indicators. Connectors were recentered. Step progress, saving, ownership, paid/free branches and provider readiness are unchanged.

These two hit-area corrections and the Slate Edge theme correction await the main agent's settled browser recheck. This receipt does not claim complete rendered certification or a physical-device test.

## Complete source ledger

Counts below are source instances, not rendered row/control totals. A zero-control route can still consume an adapted child or shared loading/error surface.

| File | Pressable | SelectField | SiteInput | Native button/input | Current SHA-256 |
| --- | ---: | ---: | ---: | ---: | --- |
| hub/src/components/dugout/CustomMatrixPanel.tsx | 22 | 20 | 8 | 1/1 | 43a9b08ab34ce0af0b48aa1383eb518571cfc5bd9490e1a3981e3b6b0b9f6d5b |
| hub/src/components/dugout/PipelineBuilder.tsx | 8 | 13 | 3 | 0/2 | eae66cb18b8bc56c7f6ff2837a55b98326f7ec74542a7300f0a18dd28edaf108 |
| hub/src/components/dugout/DugoutClient.tsx | 70 | 0 | 1 | 0/2 | dd77fb7cfba76025ec6df1907109c40ae63aa9c59461637d9dd49394d1e6a0ef |
| hub/src/components/dugout/MatchupPitchBreakdown.tsx | 2 | 0 | 0 | 0/0 | 90dcba9d6ce38ee92fa7ae2220182dcf76ee98fd38983d4005ddc413cec6b87d |
| hub/src/components/dugout/SlateEdgeOverlay.tsx | 14 | 0 | 1 | 0/0 | 7fbf850068d094ee27e90fa4646aebf1164f697462481c56db4ec7095d96a413 |
| hub/src/components/odds-terminal/OddsTerminalClient.tsx | 34 | 1 | 3 | 0/0 | cb44be47c6a23de6ba7776ab842dd080ef7bd25ad966fcd2330d55e6aa381756 |
| hub/src/components/batter-cost/BatterCostClient.tsx | 8 | 0 | 0 | 0/0 | 39ee8e8032a3cd96ee52c99361da9ccc76e7e3f33fae11175ce3a95974747dcd |
| hub/src/components/allstar/AllStarClient.tsx | 6 | 1 | 1 | 0/0 | fc0f9ce40ba4bc2c9a30542257a516f80da6314c430bba355e88d67a73432b93 |
| hub/src/components/daily-recap/DailyRecapClient.tsx | 3 | 0 | 0 | 0/1 | d2be6977cf568a327713af804aa3dc263593a13a569007ec758a7fbf83407743 |
| hub/src/components/weather/WeatherLabClient.tsx | 3 | 0 | 0 | 0/0 | 00f047476fee344b8b979fe5b6d5acd97a6fcec5ebabcb98f0ed948975eb9fd0 |
| hub/src/components/synergy/SynergyClient.tsx | 4 | 0 | 0 | 0/0 | 4a9987e303abbf8f37c24d332fe98cb21278093246858c297727d08f874cd5da |
| hub/src/components/the-public/ThePublicClient.tsx | 5 | 0 | 0 | 0/0 | 55647c6f3e4be8db2c0ab83746003baf9be17bf2350e788a7033663d0899500c |
| hub/src/components/slate/GameMatchup.tsx | 1 | 0 | 0 | 0/0 | 6177ce281ccf9bd7014ed5daa9feca10fda7ec580238503d5a8737a02cc26e07 |
| hub/src/components/slate/PitcherVsLineup.tsx | 0 | 0 | 0 | 0/0 | c03706379aabc1bd3d229a720057ad947b08cb087244ff3b205e2ee6955ad969 |
| hub/src/components/slate/PitcherVsLineupExperience.tsx | 5 | 0 | 0 | 0/0 | 2d6f3874bdc3ae075fd2120b85f1eaff61037a075e3b1128c0c6ecf98696dd6d |
| hub/src/components/slate/SlateBreakdownClient.tsx | 3 | 0 | 0 | 0/0 | b4f0608037925313f9fc7ce21bf0afa9c465e875ef7cc99fac7c04a1b058ce3b |
| hub/src/components/pitcher-report/MatchupTables.tsx | 1 | 0 | 0 | 0/0 | d555bb4483acf81f6c2aebc3531e527c9a099ec40b2955b9eb27df340b343984 |
| hub/src/components/pitcher-report/PitcherReportClient.tsx | 5 | 0 | 0 | 0/0 | ed1c642f334b264d95f36aa86ec204d70a55d464ce9a6dcc561de3e0652b5b45 |
| hub/src/components/contact/ContactFlightStage.tsx | 8 | 0 | 0 | 0/0 | 302d6669eb96691057a1b10e48f121a50ea9d09e7e0c812cefc443a289852cf0 |
| hub/src/app/spray-charts/error.tsx | 0 | 0 | 0 | 0/0 | 3ad5007a5cb328404ea9bfdbad68566625b8575e2e0bbda5dd110c2a6cb5db31 |
| hub/src/app/spray-charts/loading.tsx | 0 | 0 | 0 | 0/0 | bf746ab49aeec2b5ba8fc323bd7f4fc0860751d2a7ef708524512edaf14d1156 |
| hub/src/app/spray-charts/page.tsx | 0 | 0 | 0 | 0/0 | c73c9815c40288ace076e195aea783056c5b7ce013f86e11290147dc48f2c2ab |
| hub/src/app/spray-charts/SprayChartsExplorer.tsx | 12 | 0 | 0 | 2/1 | fb49908834aa31e65abcd9e8a63b5580432a383bf81503c5c8191d9330b41dc6 |
| hub/src/app/sports/error.tsx | 0 | 0 | 0 | 0/0 | b16b9b68509f95f83e0ad2bf988d0a4ed731af1817a7627adc60561a6e2c3311 |
| hub/src/app/sports/layout.tsx | 0 | 0 | 0 | 0/0 | 9aa83f82cddb4487aa21ced521fe35a14373012c2098c9890596217e8d4dd987 |
| hub/src/app/sports/loading.tsx | 0 | 0 | 0 | 0/0 | 1df693f826538d034bcb747b187bcc6b0ea733bb3385ae7d995e41a68c7565c1 |
| hub/src/app/sports/page.tsx | 0 | 0 | 0 | 0/0 | fe70b19e498645c22aeee5da393cdc61180a40a626c705c203d754f9a45b90a7 |
| hub/src/app/sports/[sport]/[gameId]/GameDetailClient.tsx | 6 | 0 | 0 | 0/0 | 338553676cde153817edef40d2a529598a08b18b43bc77847c10348539d2999b |
| hub/src/app/sports/[sport]/[gameId]/MLBGameClient.tsx | 5 | 0 | 0 | 0/0 | 971d9c5b6a838657756efd1f88b648d37149a851126d32c8718f53c40b419db1 |
| hub/src/app/sports/[sport]/[gameId]/page.tsx | 0 | 0 | 0 | 0/0 | 3290efd9758cd591351c0754ec5601e21ef59a768b726e8ddae724aa0168ab66 |
| hub/src/app/leaderboard/layout.tsx | 0 | 0 | 0 | 0/0 | 480e7154c7f4ed712b1ed52741dfe3343b13b1f5ac75878eb538cd19cfc22343 |
| hub/src/app/leaderboard/LeaderboardClient.tsx | 1 | 0 | 0 | 0/0 | 9957e5bc15a74417c0369f52392d1ba83a835b5d8f97531b581b9a8f026bbba5 |
| hub/src/app/leaderboard/page.tsx | 0 | 0 | 0 | 0/0 | 71efc6455825bab9774c98b8a3fd3378bf70953985d1f1e5c0ecf609ab3b0e9c |

### Owned style sources

| File | Purpose | Current SHA-256 |
| --- | --- | --- |
| hub/src/components/odds-terminal/odds-terminal.module.css | Existing select treatment targets visible BEUI trigger | 1092fcfb59c4e247170f52e53e09e5472e55e67f9b6c30370ba90dd0e5b0d119 |
| hub/src/components/batter-cost/BatterCostControls.module.css | Named filter-chip hit areas only | 1c0f450284fe7d7ac6f4d744e2ba51753791d197dfa30465700a2c32f178168e |
| hub/src/components/creator/creatorStoreSetup.module.css | 44px step target around 28px indicator | f2cd36d9828110b2684cfaf16c3829e64123d1c07f010c453c1cb2ad05c2f6c1 |
| hub/src/components/settings/workspaceFields.module.css | Existing scoped theme/focus styling reused by seven platform fields | 9f2d4ea54e672133f37630153eb76a7e3181cd6c5749843dc03e80ce49e511dd |
| hub/src/components/dugout/SlateEdgeOverlay.module.css | Theme-aware subtle label contrast | 2c9fefd927865a8535cb1cd8b1cb43bcdd3ae1b71ac506b95130bd30f037ea84 |


## Final local navigation and native-field targets

The main agent reported Dugout Previous day/Next day links at 38px wide, sports/scores league links at 34px high, Spray Charts Date input at 42px high, and the profile Custom input at 34x28px on phones. Source inspection confirms the profile flag is the visible native color picker; both hidden avatar/banner file inputs remain unchanged. Named local modules now define 44px arrow columns, 44px narrow/coarse league-link and Spray-date minimum heights, and 44x44px narrow/coarse color-picker minima (32px on desktop). No shared or global button rule was added. The scores route already redirects to sports, preserving the date query.

Checks: affected Dugout/profile/control suite **40/40 PASS**; full TypeScript PASS; all four CSS modules and local 44px target rules parse. Profile preserves all 91 JSX sites' original behavior attributes and both hidden uploads; lint remains its existing 2 errors with no additions. A broader cross-sport selection passes 5/6: the NBA composer route harness lacks new bestbookResearch/nbaSupplementalProps import stubs. Root received the precise fixture cause; no NBA route or test assertion was changed in this batch. The local target sources are frozen pending root's rebuilt browser verification.

| Frozen file | SHA-256 |
| --- | --- |
| hub/src/app/dugout/dugout-page.module.css | f044a65fe77dc5abc1a4358bd8bff2c3f123f084c3f97c9d004ca432568d1bb9 |
| hub/src/app/sports/scores.module.css | b9ee4998a018eb87786c7b5e5ebac0f6c9f2232a6729409adeb49712211dfa00 |
| hub/src/app/spray-charts/SprayChartsExplorer.module.css | f089659d9f5b42f003412a39404b0365e881fbf86b47038b86eb8b26bbc7ca6e |
| hub/src/components/settings/ProfileForm.tsx | 253764e86420aebf9f6f764c684dac327d1c713c713a67e518e8747023a2df6c |
| hub/src/components/settings/ProfileControls.module.css | 47f248b4003d00d023b2de95dc7a758ed3d8796ff0bd224ac88634c629b42208 |
