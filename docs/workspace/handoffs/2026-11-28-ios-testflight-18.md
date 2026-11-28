# SlipSurge iOS TestFlight 18

28 November 2026 CET. Build 18 starts from the reconciled Color checkpoint `a7d386a6` on `codex/ios-parity-20261125`. The live Vercel deployment came from main `7ce73a5d`. This is an iOS release.

## Launch and table changes

- The existing brand lockup grows into place with a brief sweep underneath. Cold launch allows 700 ms for the reveal, and a return to the app allows 440 ms before the fade. The reveal is tap-to-dismiss and respects Reduce Motion. An incoming destination can still bypass it.
- Reproduced a gray horizontal line crossing player names and the heading in the Odds Board. SwiftUI’s adaptive divider inside the pinned column had no vertical stack axis and rendered horizontally. The shared NBA and NFL table now separates rows at their edges and uses spacing between columns. The pinned player column stays readable when the prices scroll.
- Sort arrows briefly transition when tapped. The table rows stay still during that feedback. Price movement arrows use the same positive, negative, or neutral color as their data.
- The Color icon pass is included in the build, with native menus and sheets and the existing Dark and Light treatments.

## Verification plan

- Build with Xcode, exercise populated NBA and NFL tables and horizontal scrolling, and record a cold launch and a return from background.
- Verify the signed TestFlight package, assign build 18 to Internal QA and install it on Devin’s iPad. At both widths use the actual appearance menu, post type menu, message recipient sheet and Odds Board controls through all three appearances. Restore Color after the test.
