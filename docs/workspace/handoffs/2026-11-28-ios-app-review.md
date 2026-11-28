# SlipSurge iOS App Review preparation

Date: 28 November 2026 CET
Branch: `codex/ios-parity-20261125`
Installed release tested: `com.slipsurge.ios`, TestFlight 1.0 (15), SlipSurge LLC
Live web baseline: `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5`

## App Store draft

- The existing app and the first Ultimate subscription belong in the same App Review submission. The U.S. product is `com.slipsurge.ios.ultimate.monthly`, $19.99 per month. Its store draft already has a paywall screenshot and subscription review notes from prior setup. The previous app draft has listing text, keywords, support and marketing links, and copyright. See the [billing checkpoint](2026-11-28-ios-testflight-13-14.md).
- App Store Connect asked for Apple Account authentication when opening the app draft. Use the existing app record after reauthentication. Confirm the current product state, storefronts, release mode, age rating, content rights, privacy answers, reviewer sign-in and iOS build selection. The public [privacy policy](https://www.slipsurge.com/privacy) and [support page](https://www.slipsurge.com/support) returned HTTP 200.
- Captured the actual signed-out Scores screen using iPhone 18 Pro Max at 1320 × 2868 and iPad Pro 13-inch at 2064 × 2752. Local files are under the Mac's temporary release evidence directory, `AppReviewScreens/iPhone-Pro-Max-Scores.png` and `AppReviewScreens/iPad-13-Scores.png`. Reviewed both captures for clipping and personal data. Keep raw screenshots out of the repository.
- Build 15 retains Discord, X and Whop primary sign-in and the email form. Source and build lack a login option that provides a private email address, including Sign in with Apple. Verify an equivalent option before selecting a review build. For native Apple sign-in, configure the app identifier, Supabase provider and account lifecycle, including revocation on deletion. Retain the existing provider and account access checks. [Apple guideline 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)
- Provide a dedicated reviewer account with ordinary member permissions that can reach the Apple sandbox paywall. Use App Store Connect's private App Review Information for reviewer credentials. Keep credentials and any private provider details out of the repo and chat. The sandbox allowlist currently covers the controlled QA account. Public Apple billing is disabled.

[Apple first subscription submission](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)

[Apple review information](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review/)

[Apple screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

### Draft text for App Review

SlipSurge provides scores, sports research, odds comparisons, and a member community. Its pick tools track and discuss selections. SlipSurge does not accept wagers.

The optional Ultimate subscription unlocks the full NBA and NFL research boards. To test the monthly subscription, sign in with the reviewer account listed in App Review Information. Open Memberships, select View available offers, and choose Subscribe with Apple. The in-app purchase product is SlipSurge Ultimate Monthly at US $19.99 per month. After Apple confirms the sandbox purchase, Research opens the NBA and NFL Odds Boards. In Memberships, Restore Apple purchases restores the eligible Apple subscription for that SlipSurge account.

## Physical QA and evidence

- Apple delivered a signed sandbox renewal following the prior purchase and Restore. Production updated the same subscription row and extended access for another period.
- The controlled creator published one tracked NBA pick with no stake into the existing unlisted QA group. The member navigated through Community → Joined → Picks on the physical iPad and saw the new pick. Anonymous mobile Feed and the public group page omitted its content, and the anonymous direct post API returned HTTP 404. The private fixture remains available to the two test accounts. TestFlight 15 dropped a direct Picks link during cold account restoration. The task branch now defers the community link until the saved account is restored. Xcode built the fix and XCTest opened the exact private Picks view from a completely stopped iPhone 18 Pro simulator with the existing member account. The fix is outside installed build 15.
- The iPad opened the paid ParlayParty offer with its $1 one-payment, seven-day terms. An account with Apple Ultimate and no creator membership still could not open its Picks or Rooms. The existing offer points to live Whop billing. To verify purchase, callback and unlock without a real charge, configure a dedicated Whop sandbox account, product and webhook on an isolated test environment. Creator Discord claims need a separately linked consenting Discord test account and a controlled server role. The second SlipSurge account currently has email sign-in only. The creator opened the existing Discord setup in the iPhone simulator. Production lists an integration for ParlayParty and none for the unlisted QA group. No member role was granted or removed. [Whop sandbox](https://docs.whop.com/developer/guides/sandbox.md)
- A fresh production follow reached the physical TestFlight iPad with the creator avatar. APNs returned 200. An Inbox-only assertion missed the expected destination. The production Activity item was marked read. A second isolated run asserted the creator's profile directly, confirmed the banner opened that profile, and verified the corresponding event was marked read in production.
- The current scoreboard had pregame events when checked. A real sports-event push on this build requires a supported live fixture. No production deployment, new Apple submission, real Whop charge or Discord role change was made.
