# SlipSurge TestFlight 21

28 November 2026 CET. Task branch `codex/ios-parity-20261125`.

## Release source

- The internal 1.0 (21) archive uses `2f9d4341117b68f0fa1c9096ee8200c580e05a64`, with Xcode 27.2 and SlipSurge LLC signing. The export passed signature, bundle version and production APNs entitlement checks.
- This archive includes the composer’s visible feedback, finite reaction bursts, like-count transitions, local research rail motion and artwork picker transitions from the [build 20 handoff](2026-11-28-ios-testflight-20.md).
- [App Store Connect build 21](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/c05e3249-714c-487f-8825-242147386b21) is Testing in SlipSurge Internal QA. Devin’s iPad updated from TestFlight and reports `com.slipsurge.ios` 1.0 (21). Apple accepted the upload with the existing Giphy SDK missing-symbol warning.
- Main was `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5`. The Vercel production deployment was `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp`, and the web, brand and workflow trees match main.

## Device QA

- The controlled signed-in Free account liked and unliked its QA pick and toggled and restored its fire reaction at 756 × 1158 and 375 × 724. Both checks ran on build 21.
- At both window sizes, Research opened The Court and The Sideline through the signed-in Free previews. Their production tables loaded, accepted an available matchup selection, restored All games and scrolled horizontally.
- The full-screen composer accepted the fresh FanDuel +430 for Andrei Iosivas anytime touchdown. A separate signed QA call used the original +450 from the stored build 20 pick and received the production HTTP 409 price-change response.
- QA held exact production quotes in the iPad composer using two successive draft selections. The selected prices stayed fixed during polling, while other parts of the slate moved. The production price rejection and the native composer feedback are verified independently. Display of the price rejection on build 21 still requires a move in a retained on-device quote.
- The composer’s actual character-limit feedback stayed immediately below its own toolbar and could be dismissed at 756 × 1158 and 375 × 724. The close glyph lacked a reliable accessibility name in build 21. The follow-up source explicitly names and identifies that control, and compiled for the iPhone 18 Pro simulator.

## Sportsbook screenshot import

- Current iOS Compose supports attaching a photo and manually adding a tracked pick. The import path would pick an image through PhotosPicker, recognize lines on-device with Apple Vision and match each leg against the same authenticated catalog as the manual pick builder.
- The QA OCR probe recognized the market, book and price in a real SlipSurge QA draft image. It read Iosivas with a lowercase “l” in place of the capital “I”. Using the known matchup, the catalog check resolved Andrei Iosivas, Anytime touchdown, line 0.5 and FanDuel. The image showed +450 and the catalog showed +430. The review should show original text beside the catalog match and require a choice for ambiguous names or incomplete legs.
- Use the confirmed game, player, market, side, line and book to construct the existing tracked-pick draft. Keep the screenshot quote distinct from the current offer, show price differences and keep current server revalidation. An already-placed slip whose game has started would require a separate historical tracking path. Screenshot recognition and sharing should be separate actions, with the image kept on-device while matching.
