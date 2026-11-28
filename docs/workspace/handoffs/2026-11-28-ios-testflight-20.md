# SlipSurge TestFlight 20 and motion follow-up

28 November 2026 CET. Task branch `codex/ios-parity-20261125`.

## Internal distribution

- Build 1.0 (20) was archived from `c60bec5b993033c7c2327e791725eb1bc43301f4` with Xcode 27.2 and the SlipSurge LLC distribution team. The exported IPA passed signature verification and carries the production APNs entitlement.
- [App Store Connect build 20](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/60d9976f-70a0-4907-8d4e-4fd6e0ce0343) is Testing in SlipSurge Internal QA. Devin’s iPad reports `com.slipsurge.ios` at 1.0 (20) after updating from TestFlight. Apple accepted the upload with the existing vendor Giphy SDK missing-symbol warning.
- The interactive walkthrough and first-account journey are in this build. See [the interactive first-run handoff](2026-11-28-ios-interactive-first-run.md) for the implementation and the earlier signed development checks.

## Devin’s iPad

- At 756 × 1158, build 20 replayed and reset the first tutorial interaction, submitted native registration and sent the verification email. The owner opened the email on the iPad, and iPadOS reopened SlipSurge in a smaller window. Several development installations on this iPad also register the email callback scheme. The official build showed Welcome after returning to full screen, so QA resumed using the verified account’s regular email sign-in on build 20.
- Full-screen Account Setup passed. A no-wager NFL pick was shared with Followers and confirmed in My Picks. The new account created an unlisted free community and received the native creation confirmation at the same window size.
- The separate resized account replayed and reset the practice at 375 × 720, submitted signup, verified by email and signed in on build 20. Its four Account Setup steps passed at 375 × 720. After a test runner exit, the next posting attempt received the production price-change rejection for an NFL leg. The rejection was below the visible portion of the composer. QA reconnected over USB and selected a fresh quote. Build 20 posted the no-wager Followers pick, read it back in My Picks, and confirmed creation of an unlisted free community at 375 × 720.
- The resized account reopened its new community from Joined after a fresh launch at 375 × 720.

## Motion after build 20

- Reaction artwork releases its frame updates after the burst finishes, including in Feed, game plays and messages. Feed like counts update in place.
- Research pickers animate their own chevrons. Tool rails animate the selection indicator locally and update the research behind the control immediately.
- Composer feedback now stays immediately below the navigation bar, where a resized window can show a price rejection or another submission message while preserving the draft and its controls. The new implementation compiled for the iPhone 18 Pro simulator. A runtime check of the new notice stopped at the simulator's signed-out composer gate.
- iPhone 18 Pro simulator QA verified both Odds Boards with populated tables and horizontal scrolling. It also selected and cleared a real matchup in each board’s picker. Both boards retained independent controls.
- A local SwiftUI fixture compiled the exact shared burst modifier and replayed two consecutive fire reactions. The recording showed two bounded bursts and a clear resting frame. The fixture also received the simulator’s system Reduce Motion preference when enabled through Settings. A simulator attempt to reach the private QA pick through a separate sign-in stopped before the reaction control.

## Workspace continuity

- Main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` and production Vercel `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp` were checked before this build. The release source matches main for the web app, brand assets and workflow tree. The Mac’s existing project and Xcode scheme edits are in the primary checkout.
- Device evidence and runner artifacts stay in local QA storage. Motion work is tracked on the iOS branch for the next archive.
