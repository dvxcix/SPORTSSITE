# Shared research and community visual polish

## Direction

Continue the existing SlipSurge interface and the approved VOLT portrait treatment.
ENERGY 2 / RHYTHM 2 / MOTION 1. Members should recognize the same player, team,
community and tools as they move between research and social pages.

The visual target is the incumbent interface with real portraits, league/team/book
marks, primary/secondary team colors, legible dark portrait headers, native-theme
content and grounded image depth. Lime identifies SlipSurge actions; red/green
continue to communicate actual changes. No generated brand artwork or new
product destinations. Team palettes are semantic, not decorative page fill.

Applied the installed Uizze ui-taste craft/state guidance and the existing
interface-design direction. Antislop mode remains AFTER, as the owner chose.
This continues the established design rather than inventing another concept.

## Changes

- NBA and NFL player drawers share a stronger team-color portrait header, dark
  text scrim and readable scoped foreground tokens in both themes. Existing
  data, status, tabs, books, comparison and profile links remain with callers.
- The complete research tool picker now has the actual NBA/NFL mark and a
  distinct identity header. All 17 NBA and six NFL tools remain searchable.
  Tool-picker search clearing has a 44px target and returns focus correctly.
- Community directory and group workspace share one banner component. Custom
  covers stay intact; logo-only groups use their actual image for a static
  ambient cover. The directory lazy-loads images; the open group prioritizes
  its header. Fixed dimensions reserve space during decoding.
- Profiles show actual league marks with sport preferences and actual community
  logos in creator links. The ambient fallback cover no longer runs an endless
  decorative animation. Custom uploaded banners and avatar decorations remain.
- Shared Feed/profile/community pick cards have a larger real headshot and a
  restrained team-colored identity row. Legacy picks with a headshot can use it
  without requiring a provider player ID. Missing artwork keeps existing honest
  fallbacks; no guessed player identity or new data request is introduced.
- Posts render immediately, without a staggered opacity-zero entry. The pick
  builder and story viewer load on first use. Both were opened in the browser.
  Take/Pick/Poll/Research, attachment tools, audience and sport choices remain.
- Empty stories use a compact row. Populated story rails have one padding layer
  and consistent portrait dimensions, bringing the conversation higher on phones.
- Expanded desktop and phone navigation use the finished horizontal SlipSurge
  wordmark; the collapsed rail uses the symbol. No replacement artwork was made.
- Removed the separate sidebar page-search input. Header search, Ctrl+K, native
  command fallback and full Search use one deduplicated destination catalog.
  All research tools remain reachable with league access and game/date/book/mode
  context preserved. Full Search owns its input instead of duplicating the header.
- Search suggestions identify leagues with real marks. Header input/clear targets
  are 44px. Follow uses the brand action color without the old glow treatment.
- The owner deprioritized locating a separate SwiftUI custom icon pack. Existing
  functional icons remain consistent; league/team/book marks remain actual assets.

## Automated checks

227 checks passed: production-source contracts, research menus/section rails,
saved-research loading and focus, watchlist posting, VOLT authorization and chat
controls, mobile comments/replies, community collections/linking, NBA identity
guards, shared navigation search/context, blocked-user/account-switch safety,
and Feed/profile pagination and visibility. Source checks are distinct
from browser interactions and real provider/payment certification.

Changed production components pass scoped ESLint. The illustrative database
fixture has three pre-existing explicit-any lint errors at lines 18, 40 and 42;
this pass does not suppress or count those as passing. Its changed pick fixture
now includes the existing Tatum portrait/ID so the actual shared component can
be reviewed. TypeScript and the optimized build pass.

## Browser checks

ChatGPT in-app browser, local optimized build with clearly labelled illustrative
data and actual application components. Desktop 1440x900 and phone 390x844,
light/dark: Feed, profiles, communities, community workspace, NBA/NFL drawers.
No page/dialog horizontal overflow in the reviewed states. NBA drawer widths
390/639px, NFL 389/679px, with equal scroll/client widths. NFL close control
stays inside the settled 1440px viewport. Badge popover is 300px wide on phone,
with scroll/client width 299px, and its artwork remains contained.

Exercised league switching, category disclosure, global search/clear/focus return,
both complete tool pickers, no-match/clear, player sections and NFL sportsbooks,
community search/no-match/clear and chat entry, structured pick opening, story
opening/closing, and comment typing/clearing. Mobile comment text is 16px.
The final navigation pass also checks expanded/collapsed wordmarks, phone menu,
all 17 NBA destinations in full Search, real tool navigation with preserved board
context, and Ctrl+K focusing the single search input after a fresh load.
Saved evidence is in the workspace outputs/site-visual-polish-20261211 directory.

Final browser recheck: both story frames are 60x60px; the populated rail is
144.85px high instead of167.85px in the same fixture. The first desktop post
moves from619.85px to596.85px. This is measured layout space, not a latency or
frame-rate claim. The opponent label computes to rgb(225,231,238) in light mode,
and the profile fallback cover's animation-name is none. Browser error log empty.

Main advanced during the review. Preserved4166d1f3 (NBA Pikkit startup recovery)
without overlapping UI edits. The reconciled source passes the197 UI/source
checks again and its110 collector compatibility checks; no jobs were executed.
The final navigation-expanded suite passes227/227. The optimized build generated
all278 pages and passed TypeScript. The fresh optimized browser confirms one
search field, Ctrl+K focus, 136px horizontal wordmark, both phone logo themes,
390px page containment and the Follow action without gradient/glow.

This is a shared-component and named-surface pass, not certification of every
site route, physical devices, current sports-source coverage or payment flows.
Field latency/Web Vitals were not measured; no numeric speed claim is made.

## Release boundaries

No database mutation, capture replay, sports calculation or archive-rule change.
VOLT remains admin/MFA-only and purchases remain off. The separate real sandbox
renewal/recovery follow-up at 01:07 Europe/Berlin December 12 remains in place.
Its processes, draft PR173 and private billing work were left untouched.

## Production verification

GitHub main d5ffaf94711331bd4f19a292434984df57061ae8 deployed through Git to
dpl_AZWnTGMhYW3ssQQSv2owRTP6FGbQ, READY and aliased to www.slipsurge.com.
ChatGPT browser verified the actual production wordmark asset from that deployment,
one search field, no sidebar input and Ctrl+K focus. Real Tatum drawer opens with
its portrait/team header and existing controls; phone scroll/client widths both390
in light/dark. Live Feed renders posts, community cover/avatar images load, and
the owner's profile/connected-account artwork loads with no page overflow.
Browser error log empty. Restored the existing Court game/date/book and dark theme.
No post, purchase or live model request was submitted for this check.
