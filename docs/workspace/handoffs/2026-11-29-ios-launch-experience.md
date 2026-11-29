# iOS launch experience and Ultimate offers

Task branch `codex/ios-parity-20261125` continues the [build 25 installation handoff](2026-11-29-ios-scan-slip-rungs.md) from `c50103ff36c1500d5a35dceb870719efaa36cbfe`. Refreshed main is `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` and the live site points to Vercel deployment `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp`.

## Scroll and first run

- The tab bar occupies its own row below the `TabView`. Each navigation stack gets the actual remaining height. The Feed control and both research detail layouts have lost their extra guessed tab-height padding. Bottom legal controls on the sign-in screen have 44-point targets.
- The signed-out tour remains skippable with links to real destinations. Completing native account setup queues the tour for the signed-in Feed, including when the person skipped the original splash tour. The new Scan Slip lesson demonstrates an example image becoming a 6+ receptions leg. The existing five practice lessons and the first-pick and first-community prompts are retained.
- Account setup shows four animated chapter headers, and the offer and tour transitions honor Reduce Motion. Replay remains in You → Account and settings → Replay app walkthrough.

## Scheduling an Ultimate sale

1. In App Store Connect, select Ultimate Monthly and configure an introductory offer with the intended price, duration, storefronts, and sale dates. Apple's pricing and eligibility govern checkout. [Apple introductory offers](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-introductory-offers-for-auto-renewable-subscriptions/)
2. In the native Admin Announcements area, open Ultimate offer. Enter the campaign name, optional message, and the matching start and end times. Preview it, enable it, and save. The schedule uses absolute UTC timestamps. The dashboard editor displays times in the operator's locale. The existing update polling can deliver it without a new app binary once this backend is deployed.
3. Eligible members see the entry in Feed after the new-user steps. Tapping opens the animated offer sheet with Apple's localized introductory terms and standard monthly renewal price. Checkout still uses the existing signed StoreKit receipt flow. If Apple has no eligible offer the campaign is omitted. Dismissals are scoped per member, device and scheduled campaign.
4. For cancellation retention, configure the message, optional artwork, and eligible discount in App Store Connect Retention Messaging. Manage Apple subscription opens Apple's subscription sheet. Apple can display the reviewed retention offer there as part of the cancellation flow. [Apple Retention Messaging](https://developer.apple.com/videos/play/wwdc2026/309/)

Campaign drafts and schedules live in the new service-only `native_ultimate_campaign` table. Its reviewed migration is `20261129013325_native_ultimate_campaign.sql`. The table uses explicit grants, RLS, and a singleton key. Admin saves compare the existing revision and stored payload. The native announcement response only exposes an active campaign to Apple-enabled accounts, and the app checks StoreKit introductory offer eligibility. General site settings are publicly readable, so this feature uses a separate table. The migration and native backend are staged on the task branch. The holiday price, storefronts, schedule and retention discount are business inputs for Apple configuration. This checkpoint creates no live offer.

## Verification and public review

- Xcode 27.2 built the Swift app. All six practice and reset actions passed on the iPhone 18 Pro simulator. XCTest tapped the final sign-in information control on the iPad mini simulator at 756 × 1,158 and 375 × 753. At 375 × 753 the control ended 27 points above the top of the tab button. A separate iPad simulator fixture opened the first-run tour after setup on an existing installation, and opened and dismissed the animated offer sheet with test price terms.
- Native announcement and campaign regressions passed. They cover scheduling boundaries, visibility, admin authorization, edit conflicts, and database grants in isolated Postgres. The Hub typecheck and production smoke suite passed 135/135.
- The campaign backend and one reviewed migration need a controlled deployment before real campaign QA. Check an eligible and ineligible Apple sandbox account, the paid and renewal prices, expired campaign behavior, and cancellation retention. Public submission also needs a review-eligible archive and the first Ultimate subscription in the same review, plus the reviewer sign-in, privacy details, and login-services work in the [App Review handoff](2026-11-28-ios-app-review.md).

## Internal TestFlight build 26

- Archived source `4b4f741cd9de5a67cb6aae55ef7d8e854edfb411` with Xcode 27.2, verified the signed app and its `com.slipsurge.ios` bundle at version 1.0 (26), and uploaded it as Internal Testing Only. Xcode reported upload success on November 29 at 02:38 CET. Apple reported a missing vendor framework dSYM for GiphyUISDK during symbol upload. The preceding [Internal QA build](2026-11-29-ios-scan-slip-rungs.md) is 25.
- App Store Connect requested a fresh sign-in. Processing completion and Internal QA assignment are pending verification. The connected iPad was unlocked and still reported 1.0 (25) at the physical checkpoint. Its TestFlight app details did not open in the update attempt. After Apple sign-in, check build 26 in [TestFlight](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios), add it to SlipSurge Internal QA, and verify the installed build on Devin’s iPad. Recheck the last Account control and walkthrough replay in both window sizes while signed in.
