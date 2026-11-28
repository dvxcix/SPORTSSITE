# SlipSurge iOS Build 16 and native tab redesign

28 November 2026 CET. Task branch `codex/ios-parity-20261125`. The development work starts from `8764f569`. The Mac checkout in Documents retains its previous local Xcode changes.

## TestFlight

- Build 16 (1.0, `com.slipsurge.ios`) is the Feed header and canvas checkpoint at `8764f569`. Archived with Xcode 27.2, verified the distribution signature and production APNs entitlement, and assigned the build to [SlipSurge Internal QA in App Store Connect](https://appstoreconnect.apple.com/teams/40a0b662-001a-43d7-991f-cd0b5ac05f4a/apps/6839724521/testflight/ios/9970736d-650e-491a-9884-1a1363d77d7e). Apple accepted the upload with the existing missing GIPHY framework dSYM warning.
- Devin signed into TestFlight after the StoreKit sandbox setup had left Media & Purchases signed out. Installed the update on Devin’s iPad, verified the installed bundle and build with `devicectl`, and opened the signed-in Feed. Local evidence is in the Mac release QA folder under `Build16Evidence`.
- The tab redesign below runs in the separately signed LLC development app. Internal-only build 16 remains independently installed. A subsequent App Store distribution archive should use the reviewed redesign commit.

## Native design

- Research groups the NFL, NBA and permitted MLB work by league and uses the real league marks. Both Odds Boards have their own one-tap link and distinguishable VoiceOver labels. Workspace, My Picks and Matrix Marketplace remain on the Research landing screen.
- Community starts on Joined with grouped membership rows and direct room entry. Browse and community creation remain accessible. Community settings and member controls share one menu, leaving room for the group name at phone width. Used the [Discord channel list](https://mobbin.com/screens/cb2ab813-8e03-4d6a-82ec-31f61848c146) as a reference for recognizable room rows and keeping the active group visible.
- Inbox retains separate Activity and Messages totals. Activity retains its selection when switching to Messages. Message search is below the fixed Inbox section selector so the controls stay in place. The thread list retains actual member avatars, request counts and native message actions. The [Instagram inbox](https://mobbin.com/screens/fafb59d5-9aa6-4c27-8ead-ddd7098eb85b) informed the position of search relative to the conversation list.
- You shows the configured profile cover in a clipped native frame, with room for the portrait, profile actions, stats, socials and memberships. Profile artwork supports animated GIF and WebP when members use those formats. ParlayParty currently has a still PNG cover and an animated Two-Minute Drill decoration.
- Color uses natural-color pictographs for the shared destinations and commonly used controls. Light and Dark retain the existing monochrome icon family. League, sportsbook, social provider and member artwork retain their own colors. Back, overflow and similar navigation controls use native symbols.
- The SlipSurge mark reveals on ordinary cold openings and when returning from the background. First-run onboarding remains under its original preference. Deep links, notification routing and required account recovery can proceed immediately. Reduce Motion skips the launch transition and preserves still profile artwork.
- Avatar playback had an empty placeholder before its first tile loaded. The empty view could suppress SwiftUI’s load task. A rendered placeholder now starts the load, and Core Animation advances through the bundled atlas on one layer. The player pauses when offscreen or inactive. Native animated media now supplies the correct boundary count for discrete keyframes.

## Verification

- Xcode 27.2 compiled the final source for the iPhone Simulator and the signed physical iPad target. `node ios/scripts/build-avatar-motion.mjs --check` and `git diff --check` passed.
- The signed-in iPhone 18 Pro simulator passed both Odds Board shortcuts, Joined and Browse, community Rooms, Activity and Messages, retained Unread selection, and profile Picks. Captured the SlipSurge mark both after launching the process and after bringing it back to the foreground. The return preserved the open You tab.
- Devin’s signed-in iPad passed the same navigation at 756 × 1,158 pt and at 375 pt wide. Switched Light, Dark and Color in Account settings and restored Color. Compared successive frames on the physical device and the iPhone simulator to verify the Two-Minute Drill decoration advanced on both the portrait and the You tab. The PNG cover remained visible.
- Independent visual review found a missing compact Rooms title and low-contrast search prompts. The single community options menu keeps the title visible. The revised Inbox prompt measured 7.25:1 in the iPhone Color capture. The final focused prompt and compact-toolbar check passed on the iPhone and on Devin’s iPad at 756 × 1,158 pt and 375 × 724 pt.
- The reference and all native captures are in `NativeTabsQA` inside the Mac release QA folder. Keep recordings and production user content outside Git.
- Vercel production was checked at `7ce73a5d` and no web deployment or data mutation was needed for this pass.
- Before integrating the iOS branch into main for a public release, review the unrelated existing web-side conflicts identified by the merge preview. Several backend changes already reached main as separate pull requests. Main remains canonical for the live web app.
