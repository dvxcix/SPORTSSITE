# iOS tracked pick price review

Task branch `codex/ios-parity-20261125` resumes Scan Slip checkpoint `83a1183fcc8311d1a1e716e89db85dcc7e0eb535`. Verified main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5`. Vercel production deployment `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp` reported READY and the public privacy route returned HTTP 200. This change is iOS-only.

Build 23 remains installed on Devin’s iPad. The signed-in QA draft in that build holds the real Fanatics anytime touchdown offers for Bam Knight +230, Harrison Wallace III +525, and Hunter Long +1700 in WAS at ARI. Build 23 handles a price rejection with a composer banner and supports manually editing a leg. The draft was left open awaiting a real offer movement.

The follow-up source handles a price-specific 409 by reading the same authorized slate endpoint, matching the same game, player, market, line, side and sportsbook, and showing the previous and current prices. An unavailable or ambiguous offer requires editing the affected selection. Accepting prices updates the existing draft and waits for another explicit Post action using the same draft ID. The iPhone 18 Pro simulator build passed. The physical live price test and the new review UI checks are pending at this checkpoint.

## Follow-up build and App Review checks

The exact source `cbc8f8f1c7e3a6669afe544d5a57e179b9a41f9a` passed the standalone price matching and draft regression checks. It archived and was signed with production APNs. Apple lists [TestFlight 1.0 (24)](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/13436b88-6aeb-457f-b042-c0e28e724e91) as Internal Only, Ready to Test. It remains unassigned to the group during the held build 23 test to avoid updating the device mid-draft.

App Store Connect showed [iOS version 1.0](https://appstoreconnect.apple.com/apps/6839724521/distribution/ios/version/inflight) as Prepare for Submission with Add Build available, and [Ultimate Monthly](https://appstoreconnect.apple.com/apps/6839724521/distribution/subscription-groups/22632292) as Prepare for Submission. Build 24's Internal Only upload is for QA. The first subscription needs a review-eligible app version. Native sign-in still needs its reviewed private-email option under Apple's social-login rule, and the [App Review handoff](2026-11-28-ios-app-review.md) records remaining reviewer access and privacy work.

## Controlled UI checks

The production composer and price-review views ran in an isolated iPad mini simulator harness using the previously observed real +450 and +430 FanDuel prices. The harness returned a controlled 409 and blocked production writes. Full screen (756 × 1158) and resized (375 × 753) both passed. The sheet showed both prices, Keep Editing preserved the draft, Review new prices reopened it, and Accept New Price changed the selected odds. The retry matched the first request's draft ID, caption, audience and all leg fields apart from the accepted odds. The harness supplied the success response locally.

The physical build 23 draft was expanded without reopening it to hold six offers, adding Joe Burrow over 290.5 passing yards −120, Tyler Shough over 245.5 −110 and Jayden Daniels over 225.5 −120. The audience is Followers on a controlled QA account with no stake. The production watch makes read-only requests to the existing mobile pick catalog.

The physical resize check passed at 756 × 1158 and 375 × 731 on build 23. The same six-leg draft, caption and enabled Post control survived both layouts. The test left that draft open in full screen. The watched prices were unchanged through 01:03 CET, so Post had not been tapped at this checkpoint.

## Physical production price change completed

At 01:14 CET, the actual held Fanatics Bam Knight anytime touchdown price moved from +230 to +240, and Hunter Long moved from +1700 to +1500. The other four original prices stayed unchanged. Devin’s iPad remained on TestFlight 1.0 (23).

The installed build sent the original draft at 756 × 1158 and 375 × 727. Production rejected the old price at both sizes and the composer retained its caption and all six legs. QA opened the affected leg in the native editor and saw +240 at both sizes. After the resized rejection, QA explicitly confirmed +240 for Knight and +1500 for Long, then tapped Post again on the existing draft. The first XCTest check examined the still-posting sheet too soon. A fresh physical observation confirmed the composer closed, and authorized production readback from the signed-in controlled account found exactly one matching Followers parlay with the same caption, Fanatics and all six selections. The two updated prices were +240 and +1500 and the other four matched their original values. No stake was entered.

Build 23 verified the existing manual leg review and retry path on-device. Build 24 adds explicit price comparison and acceptance. The latter passed the isolated full-screen and resized simulator flow and is Ready to Test in App Store Connect. The iPad remains on build 23. Public launch stays on hold for the App Review and subscription work above.
