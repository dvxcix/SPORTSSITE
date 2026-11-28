# SlipSurge iOS header and background refinement

28 November 2026 CET. Continue `codex/ios-parity-20261125` from `6e66d10d`.

## Design

- Use one black-green Color canvas behind the status area, navigation and content. Removed the full-screen animated glow and the separate account and profile washes. Existing profile banner art, team logos and sportsbook card gradients provide the color where the associated content is visible.
- Rebuilt the Feed header with a larger SlipSurge lockup, a 44 pt Search control using native interactive glass on iOS 26 and later, and inline feed filters. The wordmark and status area have a fixed palette background. Only the filter edge takes on the native scroll effect. Branding and content use the same readable column on iPad.
- The shared section bar uses a short selection indicator and scrolls horizontally if labels need more room. Kept the established five tabs, unread indicators and signed-in avatar. The tab bar uses neutral native glass. Filter label contrast on the flat palette is 6.03:1 in Light, 8.13:1 in Dark and 7.98:1 in Color before material compositing.
- Inspected the incumbent native captures and the Feed structure from [Bluesky Social](https://mobbin.com/screens/d3471119-7046-4b0a-8f3b-93a85fb3f3d8) and [X](https://mobbin.com/screens/ef7b7aa6-f2ae-4957-a3e2-6271022bad6c). The transferable pattern is a single reading surface and an inline filter row. The first native pass wrapped Following on iPhone, drew a separate section rectangle on the scrolled iPad and picked up post color behind the status area. The revised renders corrected those three findings.

## Verification

- Xcode 27.2 builds for iPhone Simulator and the provisioned physical iPad. The signed-in iPhone 18 Pro simulator and signed-out iPad Pro 13-inch simulator exercised scrolling a populated Feed, selecting Top while scrolled, opening Research, Community, Inbox and You, and returning to Feed. Search opened and returned on the signed-in iPhone. The final guest appearance run passed in Light, Dark and Color. The iPhone 18 Pro Max simulator passed the Feed and tab checks at Accessibility Medium before its original text size was restored.
- The provisioned LLC development app on Devin’s physical iPad exercised the same signed-in navigation, Search, and scrolled Feed selection at 375 × 724 pt and 756 × 1,158 pt. A shorter 375 × 486 pt window kept the logo and controls visible. The standard test for dragging from full size initially started with that app already in a narrow window. The final full-width check explicitly restored it with the system window controls. Installed and opened the final contrast-adjusted build in that full-size window and repeated the complete navigation check.
- The local visual evidence directory is `QuietChromeEvidence` under the Mac release QA folder. App Review screenshots and TestFlight build 15 still correspond to the previous version. The design pass is available in the separate `com.slipsurge.ios.llc.development` build.
