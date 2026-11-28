# SlipSurge iOS TestFlight 19

28 November 2026 CET. Build 19 continues the iOS task branch `codex/ios-parity-20261125` from the build 18 handoff at `65bd7c95`. The live site is READY from main `7ce73a5d`.

## Changes

- Build 19 includes the compact Community spotlight layout and the large iPhone Odds Board filter sheet from `0036e1e7`. The iPad retains the two Odds Board filter detents.
- The first-run walkthrough has five user-controlled steps covering Feed and live games, Research, joined communities, creator options, and Inbox and You. The illustrations animate once as each step opens. Back, Next, Skip, and links to the real screens remain available. Members can replay it from You → Account and settings → Replay app walkthrough.
- Creator artwork shows the connection between a group, members-only access, and Discord. Selecting an emoji updates the Community setup preview when there is no custom logo. The Community receipt settles into view once the existing API confirms creation. Account setup introduces each step and uses a brief directional transition. These changes respect Reduce Motion and use existing account and creation routes.
- The branch retains the required recovered NFL ancestry. The web, brand and workflow trees match main at `7ce73a5d`.

## Distribution and verification

- Xcode 27.2 archived source `2d973d97`. The exported IPA verified as `com.slipsurge.ios` 1.0 (19) with production APNs. Apple accepted the internal upload at 22:01 CET with the existing GIPHY framework dSYM warning.
- [TestFlight build 19](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/2d3ed044-3d70-4fa4-9f77-b49009bae0a4) is in SlipSurge Internal QA. The TestFlight update succeeded and the device inventory verified the official bundle at 1.0 (19) on Devin’s iPad.
- Signed-in TestFlight QA replayed the five steps and opened the Community pop-up at 756 × 1,158 pt and 375 × 720 pt. All three benefits cleared the pinned footer at both sizes. The walkthrough opened Inbox and the creator pop-up. The tester also opened the free editor and changed its emoji in the resized window, opened the paid Storefront at full screen, and returned to Feed at full screen. These were navigation and draft checks.
- A fresh iPhone 18 Pro simulator completed first run, exposed Sign in and Join free, and reopened directly to Feed after completion. Separate runs passed Next, Back, swipe navigation, Skip, and accessibility-sized text. The signed-in simulator opened full-height filters on the populated NBA and NFL Odds Boards and dismissed both sheets. A physical iPhone remains unavailable for the release check.
- XCTest results, screenshots and the walkthrough recording stay outside Git in the Mac’s `Build19QA` directory.
