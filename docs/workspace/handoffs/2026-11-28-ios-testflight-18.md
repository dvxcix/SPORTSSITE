# SlipSurge iOS TestFlight 18

28 November 2026 CET. Build 18 starts from the reconciled Color checkpoint `a7d386a6` on `codex/ios-parity-20261125`. The live Vercel deployment came from main `7ce73a5d`. This is an iOS release.

## Launch and table changes

- The existing brand lockup grows into place with a brief sweep underneath. Cold launch allows 700 ms for the reveal, and a return to the app allows 440 ms before the fade. The reveal is tap-to-dismiss and respects Reduce Motion. An incoming destination can still bypass it.
- Reproduced a gray horizontal line crossing player names and the heading in the Odds Board. SwiftUI’s adaptive divider inside the pinned column had no vertical stack axis and rendered horizontally. The shared NBA and NFL table now separates rows at their edges and uses spacing between columns. The pinned player column stays readable when the prices scroll.
- Sort arrows briefly transition when tapped. The table rows stay still during that feedback. Price movement arrows use the same positive, negative, or neutral color as their data.
- Inline slate navigation, sportsbook pickers, and table filters use lightweight materials with 44 pt touch targets. The investigation started after an intermittent iPhone simulator SwiftUI render crash between closing the NBA filter and opening the NFL board. An early retest encountered the crash again. The physical iPad reproduction passed. See the follow-up below.
- The Color icon pass is included in the build, with native menus and sheets and the existing Dark and Light treatments.

## Build and verification

- Xcode 27.2 signed and archived source `875ab497`. The exported IPA verified as `com.slipsurge.ios` 1.0 (18) with production APNs. App Store Connect accepted the internal upload at 21:34 CET with the existing GIPHY framework dSYM warning.
- The iPad development pass loaded and horizontally scrolled NBA and NFL production lines. The iPhone 18 Pro simulator recorded a cold launch and a return to the same You tab. Populated board passes on the iPhone included both NBA and NFL.
- In the iPad development app, Color, Dark and Light completed at 756 × 1,158 pt. A separate 375 × 720 pt Color pass selected Poll in the real post-type menu, opened and dismissed the message recipient sheet, Community spotlight and NBA filters, and returned to full screen.
- [TestFlight build 18](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/1fc8f446-4572-45d7-8fcf-1dfc5a01a08c) is in SlipSurge Internal QA. TestFlight updated Devin’s iPad, and device inventory verified the official bundle at 1.0 (18). On the installed build, the signed-in Free QA account passed all six combinations of window size and appearance at 756 × 1,158 pt and 375 × 724 pt. The walkthrough selected each appearance, chose Poll from the composer menu and cancelled, opened and dismissed the new-message sheet and Community spotlight, switched Joined and Browse, and opened and dismissed the NBA Odds Board filters from the preview.
- A separate TestFlight walkthrough opened the sportsbook selector in both the NBA and NFL previews, tapped the player sort and verified the announced direction changed, then scrolled prices with the player column in view. The fuller Ultimate coverage came from the separate signed iPad development app.
- The walkthrough restored Color and full-screen Feed on the installed build. The Mac keeps the signed package, XCTest results and launch clip outside Git in the release directory and `Build18QA`. Main still points to `7ce73a5d`, and the iOS task branch leaves the matching web, brand and workflow trees intact.

## Follow-up after the build 18 upload

- Short windows get a smaller Community and Ultimate spotlight header so the feature list fits above the pinned actions. The signed iPad development build showed all three Community benefits and both creator actions at 375 × 724 pt. The artwork and title keep their larger treatment when space is available.
- Odds Board filters now open at their large detent on iPhone. The iPad retains both detents. SwiftUI’s intermittent simulator renderer crash appeared while leaving a board after the medium-height sheet had closed. A navigation control with no sheet passed, and three runs of both populated boards and their filters passed after the large-detent change. Both follow-up changes are on the iOS task branch at `0036e1e7`. A physical iPhone still needs to verify the large-detent fix in the next TestFlight build.
