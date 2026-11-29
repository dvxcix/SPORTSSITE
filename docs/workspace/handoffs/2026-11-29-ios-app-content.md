# Native app content publishing

Task branch `codex/ios-parity-20261125` continues [TestFlight build 26](2026-11-29-ios-launch-experience.md) from `489e3450c3c3b1afd74d8711e79902332192ef83`. Main is `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5` and the production Vercel deployment is `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp`.

## Editing the app after release

1. Open the native Admin workspace and choose App content. Add a compact notice or card to Feed, Research, Community, Inbox, or You. Choose its artwork, accent, call to action, and optional start and end. An empty card slot uses the normal screen layout. Use a fresh card when an announcement should be shown again to someone who dismissed the previous one.
2. Edit headings and descriptions on each of the six walkthrough lessons, sign-in, and the four setup chapters. A blank field uses the bundled wording. Preview the draft walkthrough or an individual card in the app.
3. Choose Save draft to make the edits available to other administrators. Choose Publish changes and confirm to update the public version. Restore previous version switches public content back while keeping the draft editable. The editor keeps unsaved changes if someone publishes or edits a draft first. Reload the latest draft when ready to reconcile a conflict.
4. Use Ultimate offer in the same area to schedule the in-app sale announcement. Configure the actual subscription terms in App Store Connect. StoreKit supplies pricing, eligibility, and checkout. Apple's [retention messaging](https://developer.apple.com/help/app-store-connect/manage-subscriptions/configure-retention-messages) remains the cancellation discount workflow.

The app checks for published content when it becomes active and once a minute while active. Vercel can cache the public response for up to 15 seconds. The server sends cards only while their schedule is active. The last downloaded public version can be used offline for up to 24 hours, and a cached card still respects its expiry. The app ships with working defaults.

## Release and App Review

- Review and apply the migrations `20261129021744_native_app_content` and `20261129013325_native_ultimate_campaign` individually before deploying the corresponding mobile-only backend routes. The content table uses service-role privileges, row-level security, an atomic revision check, and separate draft, published, and previous values. The public endpoint selects the published value only. Cookie and bearer writes share the existing server-side admin check.
- The reviewed binary contains all card designs, copy placements, and native destinations. Remote content carries text, dates, and bounded design choices. Keep new SwiftUI interaction logic, capabilities, and material functionality changes in the normal App Review release path. Document the editable surfaces and preview in the private review notes. [Apple App Review Guidelines, sections 2.5.2 and 2.5.19](https://developer.apple.com/app-store/review/guidelines/)
- Suggested App Review note when selecting a reviewable build. “SlipSurge includes native announcement cards and walkthrough copy that the operator can update after release. Cards use bundled designs and open existing native areas. Try the six interactive lessons through You → Account and settings → Replay app walkthrough. The Ultimate subscription uses Apple's StoreKit for localized pricing, eligibility, purchase, and restore.”
- Keep the existing [public submission checklist](2026-11-28-ios-app-review.md) for reviewer credentials, privacy details, login services, and the first Ultimate subscription. This work prepares the native content controls and related mobile API.

## Verification

- Focused checks cover the allowed content schema, exact schedule boundaries, draft/public separation, rollback, migration idempotence, client grants, and stale writes. Production smoke passed 135/135 and workspace handoff checks passed 17/17. Xcode compiled the native app for iPhone Simulator.
