# iOS TestFlight 22 · Scan Slip

Task branch: `codex/ios-parity-20261125`. Starts from the build 21 checkpoint `9c6a503c3b929b3b621ed758f8b3c56be7e8213f`. The iOS source diff is limited to the Feed composer and native pick builder. Refreshed main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` retains the required recovered NFL ancestry; the web, brand and CI trees match main. Production was read only.

Scan Slip opens the system photo picker and reads a selected screenshot on-device via Vision. The review keeps the original OCR text, groups legs by the visible matchup, and requires confirmation or removal of each leg. Unreadable book names require a selection. Combined parlay odds are never substituted for individual prices. Confirmed legs use the current matching catalog quote and enter the normal composer for further editing and server price validation. The photo is excluded from the post unless the user separately adds a photo attachment.

Source checks passed for OCR on the user's actual eight-leg FanDuel screenshot and an actual three-leg DraftKings image from a published legislative filing. Both crops lacked leg prices and readable sportsbook branding. A controlled catalog check covered an OCR typo, source matchup, a price difference, wrong-book rejection and ambiguous-match rejection. Fixture images and local transcripts remain outside Git. Physical iPad verification and TestFlight distribution are pending at this checkpoint.

## Build 22 distribution

The reviewed snapshot `2fdee4bd29d2e7b8034eb6c86d9e3382c5db2deb` archived and exported with production APNs signing and internal-only distribution. Apple set [TestFlight 1.0 (22)](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/f3fe127c-a05b-41ce-98dc-838325317cf7) to Testing in SlipSurge Internal QA. Devin’s iPad updated through TestFlight and device inventory confirmed bundle `com.slipsurge.ios` version 1.0 (22).

Production returned HTTP 409 when the controlled QA request reused the genuine previous FanDuel +450 on Andrei Iosivas anytime touchdown after the current price became +430. No pick was posted by that request. The older DraftKings quotes held in build 21 remained unchanged during observation.

## Follow-up from physical QA

Two changes follow build 22 for Internal QA. Each review row has a visible Remove control. The scanner handles the sportsbook price on a separate OCR row between a player's name and market, while keeping combined parlay odds out of individual legs. A saved real +450 screenshot exposed that layout. Device review and distribution of the follow-up are recorded separately after verification.

Build 22 passed all four image-to-review cases on Devin’s iPad. The user’s FanDuel image produced eight legs and the official DraftKings image produced three. Both cases passed at 756 × 1158 and 375 × 724 points, including sportsbook selection, opening a source leg for editing and keeping Add to draft disabled until review. The historical DraftKings image required a deliberate current-market replacement during further QA. Its original markets did not enter the composer as current picks.

The follow-up also preserves the numeric line on milestone cards and shows it in the confirmation step. Build 23 was archived from `23ab074c04589731c0365d3d65b868879188bf86`, verified with production APNs signing and uploaded Internal Only. Apple processing and physical rechecks were pending at this checkpoint.

## Build 23 follow-up and current device state

Apple marked [TestFlight 1.0 (23)](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/cf5e43d9-f87d-43c7-8263-90ee30cdb211) Testing for SlipSurge Internal QA. Devin’s iPad installed it through TestFlight. Device inventory confirmed `com.slipsurge.ios` 1.0 (23).

On the iPad, the actual captured FanDuel +450 screenshot matched Andrei Iosivas anytime touchdown against production at +430. At 756 × 1158 and 375 × 728 points, QA opened the comparison, confirmed the current quote, added it to a draft, reopened it, and changed the exact market to the 2+ touchdown line priced at +5500. Both tests verified the edited composer card, an enabled Post button and no image attachment. They closed the QA drafts without posting. The screenshots stayed outside Git.

The signed production call independently rejected the +450 as stale with HTTP 409. Rendering the rejection during an iPad Post attempt after a quote moves inside an already-open draft remains a separate device check. The watched prices held steady, so there was no such on-device submission in this pass. No production deploy or database change was required.

A final full-screen device check verified the visible Remove control, the disabled Add to draft action once the last leg was removed, and rescanning the same saved slip. SlipSurge was left open on that real quote’s review screen for the owner.
