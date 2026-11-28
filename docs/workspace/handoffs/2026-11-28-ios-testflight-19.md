# SlipSurge iOS TestFlight 19

28 November 2026 CET. Build 19 continues the iOS task branch `codex/ios-parity-20261125` from the build 18 handoff at `65bd7c95`. The live site is READY from main `7ce73a5d`.

## Changes

- Build 19 includes the compact Community spotlight layout and the large iPhone Odds Board filter sheet from `0036e1e7`. The iPad retains the two Odds Board filter detents.
- The first-run walkthrough has five user-controlled steps covering Feed and live games, Research, joined communities, creator options, and Inbox and You. The illustrations animate once as each step opens. Back, Next, Skip, and links to the real screens remain available. Members can replay it from You → Account and settings → Replay app walkthrough.
- Creator artwork shows the connection between a group, members-only access, and Discord. Selecting an emoji updates the Community setup preview when there is no custom logo. The Community receipt settles into view once the existing API confirms creation. Account setup introduces each step and uses a brief directional transition. These changes respect Reduce Motion and use existing account and creation routes.
- Reviewed the desktop changes against the current main ancestry. This release modifies SwiftUI and the iOS handoff.

## Verification

- Devin’s iPad is available for full-screen and resized verification. The owner confirmed a physical iPhone is unavailable. Simulator coverage will supplement the physical iPhone Odds Board check.
- The iPad development build passed the whole walkthrough and Community pop-up in full-screen and resized windows. The five first-run steps passed on a fresh iPhone 18 Pro simulator, including Sign in and Join free reaching the UI, completion, and relaunch. Both populated Odds Boards opened and dismissed their filters twice on the signed-in simulator.
- Archive with Xcode 27.2 and use the existing SlipSurge LLC Internal QA distribution. The signed package and private test captures stay on the Mac.
