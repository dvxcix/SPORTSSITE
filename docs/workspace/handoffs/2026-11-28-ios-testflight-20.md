# SlipSurge TestFlight 20 and motion follow-up

28 November 2026 CET. Task branch `codex/ios-parity-20261125`.

## Internal distribution

- Build 1.0 (20) was archived from `c60bec5b993033c7c2327e791725eb1bc43301f4` with Xcode 27.2 and the SlipSurge LLC distribution team. The exported IPA passed signature verification and carries the production APNs entitlement.
- [App Store Connect build 20](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/60d9976f-70a0-4907-8d4e-4fd6e0ce0343) is Testing in SlipSurge Internal QA. Devin’s iPad reports `com.slipsurge.ios` at 1.0 (20) after updating from TestFlight. Apple accepted the upload with the existing vendor Giphy SDK missing-symbol warning.
- The interactive walkthrough and first-account journey are in this build. See [the interactive first-run handoff](2026-11-28-ios-interactive-first-run.md) for the implementation and the earlier signed development checks.

## Devin’s iPad

- At 756 × 1158, the first practice interaction replayed and reset correctly. The native registration form sent a fresh confirmation email, and the owner opened it on the iPad. iPadOS returned in a smaller window. After returning the official build to full screen, it showed the welcome screen again. The iPad also has development installations that register the same email callback scheme.
- Verification is proceeding with a normal sign-in on the exact TestFlight build. The first pick, community creation and resized pass are pending at this checkpoint.

## Motion after build 20

- Reaction artwork releases its frame updates after the burst finishes, including in Feed, game plays and messages. Feed like counts update in place.
- Research pickers animate their own chevrons. Tool rails animate the selection indicator locally and update the research behind the control immediately.
- iPhone 18 Pro simulator QA verified both Odds Boards with populated tables and horizontal scrolling. It also selected and cleared a real matchup in each board’s picker. Both boards retained independent controls.
- A local SwiftUI fixture compiled the exact shared burst modifier and replayed two consecutive fire reactions. The recording showed two bounded bursts and a clear resting frame.

## Workspace continuity

- Main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` and production Vercel `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp` were checked before this build. The release source matches main for the web app, brand assets and workflow tree. The Mac’s existing project and Xcode scheme edits are in the primary checkout.
- Device evidence and runner artifacts stay in local QA storage. Motion work is tracked on the iOS branch for the next archive.
