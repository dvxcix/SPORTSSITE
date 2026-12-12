# Member, creator and admin workspace polish

## Direction and scope

Reading this as private sports research, conversation and business workspaces for
SlipSurge members, creators and operators. Continue the approved real-logo,
portrait and team-color language. ENERGY 2 / RHYTHM 2 / MOTION 1. Antislop AFTER
remains the owner's chosen mode. No new concept or generated brand artwork.

Intent: members choose their league and reach conversations/settings; creators
manage their own store; operators find an exact tool without a wall of links.
Hierarchy: conversation list, account identity, storefront identity and current
admin task respectively. Native theme surfaces and existing typeface remain.
Use the existing 44px controls and 4px spacing rhythm, restrained separators and
grounded image depth. Lime marks actions/selection; actual logos identify owners,
leagues and providers. Avoid competing navigation catalogs and decorative icons.

Domain: research boards, public picks, creator memberships, community conversations,
member identities, payments verification and operator queues. Color world: native
ink/white surfaces, SlipSurge lime, real team primaries/secondaries, Discord blue
and Whop orange. Signature: the same member/store identity follows its workspace.
Rejected defaults: repeated sports catalogs, redundant search fields and anonymous
business cards with no creator imagery.

Mobbin web references inspected for navigation structure only:
- [Plane](https://mobbin.com/screens/4f8af89a-da3b-4f1d-b169-8a7c4b1ba1a9): primary destinations and a labelled More entry.
- [Vapi](https://mobbin.com/screens/c738caa9-40b7-423f-be4f-2ea10412840d): secondary tools remain reachable without staying visible.
- [GitBook](https://mobbin.com/screens/5e25f82f-e668-4a52-8a81-eab81441a987): scoped navigation beside the current workspace.
No reference palette, typeface, data or product language was copied. Uizze's
installed distill/polish/state guidance and interface-design informed this pass;
no paid Uizze reference connection was claimed.

## Implemented changes

- Web menu leads with Feed, Communities, Messages and Picks. NBA/NFL selection
  opens the actual board, retaining access gates and valid research context.
  Those boards retain their existing full All tools catalog. Other destinations
  stay in labelled More and global Search. MLB administrative access is retained.
  Desktop header no longer repeats the same social links beside the sidebar.
- One message inbox includes group previews and Direct, Groups and Requests
  views. Search applies to the selected view and group/member names. Requests
  stay separate until successful acceptance; failed acceptance remains retryable.
  Removed the misleading separate count/empty direct inbox below existing groups.
- Fixed a browser-observed hydration mismatch: group dates no longer depend on
  server/browser locale and timezone differences. Direct preview dates use the
  same explicit display convention.
- Settings overview is the directory itself; it no longer duplicates that
  directory in an adjacent rail or phone select. Subpages retain section
  navigation. Actual member portrait and Discord/Whop marks identify settings.
  Creator entry now opens the self-service Studio instead of application copy.
  Removed unrelated Picks/Watchlist header actions; account navigation and VOLT
  still provide those destinations. Whop keeps the original cropped provider mark.
- Creator Studio/marketplace use the finished theme-aware horizontal brand.
  Overview previews the real store/profile cover, logo, name and bio. Optional
  storefront editor, publishing and promotion bundles load when rendered.
  Payment-status panel mounts in products/settings/product creation, rather
  than every unrelated section. Server payment ownership/readiness gates remain.
- Admin sidebar drops its duplicate filter input. Toolbar/Ctrl+K retains exact
  tool discovery; phone menu opens that same search. One category opens at a time
  and the current category can collapse. Route-group changes restore the proper
  category. Actual NBA/NFL/Discord marks identify applicable admin destinations.
  Member connection status uses the existing Discord and Whop marks with named
  connected/unconnected states, replacing the DC/WH abbreviations.

Browser-found corrections: storefront cover now has its own positioned frame,
so it cannot escape over the Studio header/brand. The setup CTA keeps its natural
height on desktop. Group preview text and trailing date/unread count occupy
bounded tracks on phones. Direct messages keep Reply visible and place pin,
forward, edit, delete and reaction tools in a named native More disclosure.
Empty reaction rows no longer reserve a blank band beneath every bubble.

## Verification

248 scoped automated checks pass, including actual request recovery, league
selection access/context, all-tool catalog reachability, admin keyboard/focus,
native message permissions/history, creator setup/wallet compatibility, settings,
VOLT authorization, saved research, and blocked-user/account-switch safety.
TypeScript passes. Scoped production lint passes with existing unpruned baseline
suppression entries retained; no lint rule was disabled for these components.

Optimized build passes, including TypeScript and 278 generated routes. Private
review uses actual application components and clearly labelled illustrative data,
not production provider/payment certification. No physical-device or numeric field
performance claim. Native installed desktop-app navigation is separate; this
change simplifies desktop and mobile browsers.

ChatGPT browser walkthrough: 1440x900 desktop and 390x844 phone, light and dark,
plus 768x1024 intermediate layout. Inbox group/member search, no-match clear,
request acceptance, Direct/Groups tabs, actual direct send/reply, settings section
selection and saved preferred book, four-step storefront setup through preview,
three-step product draft through review, Studio navigation, admin category
open/collapse and exact/no-result command search exercised locally. These actions
use the isolated review fixture, never real member communications or charges.
Private attachment retry remains an honest unavailable fixture; access protection
was not weakened. Final visual correction checks and live verification are
recorded in the release handoff. Screenshots, responsive metrics and regression
output are retained in workspace outputs/member-workspaces-20261212.

React review: new UI uses existing auth ownership and route guards; asynchronous
request recovery stays serialized. Optional editors use statically analyzable
dynamic imports with progress states. No new polling, dependency, provider call,
CSS-in-JS library, effect-based copy of derived lists or fabricated timing claim.
One test invocation used strip-only Node and failed three TypeScript file launches;
the corrected repository-standard tsx invocation passed all 248 without source
changes or skipped assertions. Existing unrelated lint suppressions were retained.

## Release boundaries

Live verification: main1e9a3082, dpl_ELWtnjtU1MGscHE4wczxoxj25GNd READY on
www.slipsurge.com. Actual owner account inbox/search/group empty state, settings
identity/connections, Studio overview/products/mobile navigation and admin exact
search exercised without sending real messages or modifying account/payment state.
Phone NBA/NFL switching opens the real board and its full17/six-tool catalog.
Final phone settings document width380px at390px viewport; console errors absent.
Owner's original pipeline-health page, dark theme and normal viewport restored.

No database mutation, capture replay, secret change, source math or archive-rule
change. VOLT stays admin/MFA-only, purchases off. Private Whop billing branch,
running sandbox services and the 01:07 Europe/Berlin December12 renewal/recovery
follow-up remain independent. No public payment enablement or allowance grant.
