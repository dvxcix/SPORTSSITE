# Shared research and community visual polish

## Direction

Continue the existing SlipSurge interface and the approved VOLT portrait treatment.
ENERGY 2 / RHYTHM 2 / MOTION 1. Members should recognize the same player, team,
community and tools as they move between research and social pages.

The visual target is the incumbent interface with real portraits, league/team/book
marks, primary/secondary team colors, legible dark portrait headers, native-theme
content and grounded image depth. Lime identifies SlipSurge actions; red/green
continue to communicate actual changes. No generated brand artwork or new
navigation destinations. Team palettes are semantic, not decorative page fill.

Applied the installed Uizze ui-taste craft/state guidance and the existing
interface-design direction. Antislop mode remains AFTER, as the owner chose.
This continues the established design rather than inventing another concept.

## Changes

- NBA and NFL player drawers share a stronger team-color portrait header, dark
  text scrim and readable scoped foreground tokens in both themes. Existing
  data, status, tabs, books, comparison and profile links remain with callers.
- The complete research tool picker now has the actual NBA/NFL mark and a
  distinct identity header. All 17 NBA and six NFL tools remain searchable.
  Navigation search clearing has a 44px target and returns focus correctly.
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

## Automated checks

197 checks passed: production-source contracts, research menus/section rails,
saved-research loading and focus, watchlist posting, VOLT authorization and chat
controls, mobile comments/replies, community collections/linking, NBA identity
guards, and Feed/profile pagination and visibility. Source checks are distinct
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

Exercised league switching, category disclosure, menu search/clear/focus return,
both complete tool pickers, no-match/clear, player sections and NFL sportsbooks,
community search/no-match/clear and chat entry, structured pick opening, story
opening/closing, and comment typing/clearing. Mobile comment text is 16px.
Saved evidence is in the workspace outputs/site-visual-polish-20261211 directory.

This is a shared-component and named-surface pass, not certification of every
site route, physical devices, current sports-source coverage or payment flows.
Field latency/Web Vitals were not measured; no numeric speed claim is made.

## Release boundaries

No database mutation, capture replay, sports calculation or archive-rule change.
VOLT remains admin/MFA-only and purchases remain off. The separate real sandbox
renewal/recovery follow-up at 01:07 Europe/Berlin December 12 remains in place.
Its processes, draft PR173 and private billing work were left untouched.
