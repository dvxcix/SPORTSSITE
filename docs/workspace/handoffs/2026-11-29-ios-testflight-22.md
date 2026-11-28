# iOS TestFlight 22 · Scan Slip

Task branch: `codex/ios-parity-20261125`. Starts from the build 21 checkpoint `9c6a503c3b929b3b621ed758f8b3c56be7e8213f`. The iOS source diff is limited to the Feed composer and native pick builder. Refreshed main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` retains the required recovered NFL ancestry; the web, brand and CI trees match main. Production was read only.

Scan Slip opens the system photo picker and reads a selected screenshot on-device via Vision. The review keeps the original OCR text, groups legs by the visible matchup, and requires confirmation or removal of each leg. Unreadable book names require a selection. Combined parlay odds are never substituted for individual prices. Confirmed legs use the current matching catalog quote and enter the normal composer for further editing and server price validation. The photo is excluded from the post unless the user separately adds a photo attachment.

Source checks passed for OCR on the user's actual eight-leg FanDuel screenshot and an actual three-leg DraftKings image from a published legislative filing. Both crops lacked leg prices and readable sportsbook branding. A controlled catalog check covered an OCR typo, source matchup, a price difference, wrong-book rejection and ambiguous-match rejection. Fixture images and local transcripts remain outside Git. Physical iPad verification and TestFlight distribution are pending at this checkpoint.

## Build 22 distribution

The reviewed snapshot `2fdee4bd29d2e7b8034eb6c86d9e3382c5db2deb` archived and exported with production APNs signing and internal-only distribution. Apple set [TestFlight 1.0 (22)](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/f3fe127c-a05b-41ce-98dc-838325317cf7) to Testing in SlipSurge Internal QA. Devin’s iPad updated through TestFlight and device inventory confirmed bundle `com.slipsurge.ios` version 1.0 (22).

Production returned HTTP 409 when the controlled QA request reused the genuine previous FanDuel +450 on Andrei Iosivas anytime touchdown after the current price became +430. No pick was posted by that request. The older DraftKings quotes held in build 21 remained unchanged during observation.

## Follow-up from physical QA

Two changes follow build 22 for Internal QA. Each review row has a visible Remove control. The scanner handles the sportsbook price on a separate OCR row between a player's name and market, while keeping combined parlay odds out of individual legs. A saved real +450 screenshot exposed that layout. Device review and distribution of the follow-up are recorded separately after verification.
