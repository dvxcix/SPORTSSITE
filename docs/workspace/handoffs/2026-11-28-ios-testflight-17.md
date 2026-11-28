# SlipSurge iOS reconciliation and TestFlight 17

28 November 2026 CET. Work continues on `codex/ios-parity-20261125` from redesign checkpoint `81dac911`.

## Reconcile with the live source

- Use the live main checkpoint `7ce73a5d` as the web and Android baseline. Vercel reports production READY at that commit. The reconciliation is a two-parent merge on the iOS task branch.
- Resolve Hub conflicts using the current main versions and verify the complete `hub/`, `brand/`, and `.github/` trees match main. Verify the complete `ios/` tree matches the reviewed redesign. Keep both histories, iOS documentation, and the shared device handoffs. The already-applied play reaction migration remains recorded in the original history and handoff.
- Keep production web files, collectors, databases and Windows work in their existing workflows. No Vercel promotion or schema operation is part of this iOS release.

## TestFlight 17

- The reconciliation commit is `cbec34a4`, with both the reviewed iOS redesign and latest live main as parents. Git reports no difference from main in `hub/`, `brand/`, or `.github/`. The public home and sign-in endpoints returned HTTP 200. The association endpoint retains its previously documented 404 when no app IDs are configured.
- Archived with Xcode 27.2, verified the production bundle, version 17, distribution signature and production APNs entitlement, and assigned [build 17](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/01103a7d-97e0-4cc3-853f-40529652ff16) to SlipSurge Internal QA. Apple accepted the upload with the existing GIPHY framework dSYM warning.
- Updated the test device from TestFlight and verified `com.slipsurge.ios` 1.0 (17) on Devin’s iPad. The signed-in walkthrough passed at 756 × 1,158 pt and 375 × 720 pt. It opened both Odds Board shortcuts, Joined and Browse, Activity, Messages and You. The QA account retained its existing access tier. Local evidence is in `Build17QA`.

## App-wide Color icons

- Audited app-owned symbol calls across Feed, Research, Community, Inbox, Account, Creator and Admin. Labels, sheet controls and empty states now use the shared artwork. Toolbars and actions in native pop-ups retain their system layout and receive object-specific Color accents. Examples include brass locks and alerts, warm paper for files and drafts, blue for conversations, silver for tools, and recognizable sport colors.
- Existing team marks, sportsbook logos, member artwork and provider assets retain their own colors. Research and scorer status glyphs retain their data colors. Filled controls use the contrast of the control’s title, while picker rows retain their platform selection and text treatment. Light and Dark retain standard monochrome semantics.
- The icon follow-up is on the reconciled task branch and in the LLC development app. The separately installed TestFlight build 17 corresponds to the reconciliation commit.

## Icon verification

- Xcode built the final icon source for iPhone 18 Pro Simulator and signed iPad hardware. The source audit and avatar atlas check passed. No web files, libraries, routes, or provisioning changes were required for the icon work.
- Signed-in checks on both devices opened the Feed composer, the NBA Odds Board, the community options menu, the new-message sheet, and the Account appearance menu. Light, Dark and Color were selected in the actual appearance picker, then Color was restored.
- The iPad repeated the tab flows at full screen and 375 × 724 pt with the icon build. The pass exercised both Odds Board shortcuts, Joined and Browse, Rooms, Activity, Messages, and profile Picks. The simulator’s earlier navigation check also passed. The Mac keeps the XCTest captures outside Git.
