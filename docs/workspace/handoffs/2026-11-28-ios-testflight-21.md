# SlipSurge TestFlight 21

28 November 2026 CET. Task branch `codex/ios-parity-20261125`.

## Release source

- The internal 1.0 (21) archive uses `2f9d4341117b68f0fa1c9096ee8200c580e05a64`, with Xcode 27.2 and SlipSurge LLC signing. The export passed signature, bundle version and production APNs entitlement checks.
- This archive includes the composer’s visible feedback, finite reaction bursts, like-count transitions, local research rail motion and artwork picker transitions from the [build 20 handoff](2026-11-28-ios-testflight-20.md).
- [App Store Connect build 21](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/c05e3249-714c-487f-8825-242147386b21) is Testing in SlipSurge Internal QA. Devin’s iPad updated from TestFlight and reports `com.slipsurge.ios` 1.0 (21). Apple accepted the upload with the existing Giphy SDK missing-symbol warning.
- Main was `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5`. The Vercel production deployment was `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp`, and the web, brand and workflow trees match main.

## Device QA

- Build 21 signed-in checks are in progress on Devin’s iPad using the controlled Free account from build 20. The build 20 runner rehearsal located the own-pick reactions and the NBA/NFL previews, including a real matchup selection and loaded tables.

## Sportsbook screenshot import

- Current iOS Compose supports attaching a photo and manually adding a tracked pick. The import path would pick an image through PhotosPicker, recognize lines on-device with Apple Vision and match each leg against the same authenticated catalog as the manual pick builder.
- The QA OCR probe recognized the market, book and price in a real SlipSurge QA draft image. It read Iosivas with a lowercase “l” in place of the capital “I”. The review should show original text beside the catalog match and require a choice for ambiguous names or incomplete legs.
- Use the confirmed game, player, market, side, line and book to construct the existing tracked-pick draft. Keep the screenshot quote distinct from the current offer, show price differences and keep current server revalidation. An already-placed slip whose game has started would require a separate historical tracking path. Screenshot recognition and sharing should be separate actions, with the image kept on-device while matching.
