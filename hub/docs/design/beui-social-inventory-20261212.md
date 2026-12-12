# BEUI social and member journey inventory, 12 December 2026

## Scope and evidence

Owner-approved cosmetic uplift, antislop AFTER. Social/member agent owns Feed,
posts/comments, pick composition/import/tailing, profile presentation, Picks,
Watchlist/My Picks/Bookmarks, messages, communities and group forms. Root owns
tokens, global CSS, shell/navigation, shared primitives, MemberAvatar, research
drawers, browser operation and release. Settings, creator commerce, authentication
and admin surfaces have separate owners. No backend/schema/API/model changes,
real sends, invitations, membership changes, uploads or payment operations.

Inventory inspected from `codex/beui-member-journey`, base `5a3360e9`, in the
shared `volt-ui-polish/SPORTSSITE` worktree. Existing root BEUI dependency and
primitive edits were present and preserved. Workspace continuity documents were
read from origin/main because sparse checkout omits their working copies.

PASS in the inventory means the source/control inventory is recorded. Final
source checks and root-operated browser observations are recorded separately
below; unrecorded interaction states remain PENDING. No CUA/browser was operated
by this agent. No numeric performance or accessibility certification is claimed.

## Direction and matching rules

Intent: a member reads a sports conversation, recognizes the author/player/book,
then responds, saves or builds a pick without losing context. Community owners
manage their own spaces with clear permissions. The focal point is the post,
selection slip, current conversation or community identity, respectively.

Domain: slate, picks, parlays, market lines, sportsbook prices, tail/repost,
community membership, private conversations, saved research. Color world:
SlipSurge lime; ink/white native surfaces; actual team primary/secondary colors;
real league, sportsbook and member imagery. Signature: player portrait, real
book mark and exact selection remain together from research to Watchlist to
post. Rejected defaults: generic social avatars, fake messaging activity and
unrelated dashboard KPI tiles.

Use the established typeface, semantic tokens, 4px rhythm, 44px targets, bounded
text tracks and restrained elevation. Team gradients identify the actual team;
lime communicates primary action/selection. Surface contrast must be inspected
in both themes. ENERGY 2 / RHYTHM 2 / MOTION 1 follows the approved existing
direction. Motion only provides selection, submission or overlay continuity and
must honor reduced motion. Do not copy BEUI demonstration data or remote assets.

Licensed source: `outputs/beui-20261212/registry.json` in the original workspace,
477 entries, with fetched exact source JSON siblings. Exact catalog keys below
are matches, not a claim that the full demo should replace an existing flow.
Core dependencies referenced by the catalog include `@beui/button-base`,
`@beui/button-stateful`, `@beui/input`, `@beui/checkbox`, `@beui/tabs`.
Root supplies their supported SlipSurge wrapper APIs before implementation.

| Exact BEUI match | Intended application | Preserve existing behavior |
| --- | --- | --- |
| `animated-modal` | Invite/report/share/import/preferences and saved-pick overlays | Existing close lock while submitting, Escape/focus return, sizing, scroll protection |
| `animated-dropdown` | Post/comment/profile actions and audience menus | Owner-only actions, report/block/mute, private-share exclusions |
| `animated-select` | Sport/game/market/side/book and directory filters | Controlled state, disabled/locked options, form names and exact option values |
| `morphic-tooltip` | Disabled reasons, record/identity details and icon help | Existing text and data, no mandatory hover-only path |
| `emoji-picker` / `emoji-picker-panel` | Post/comment/chat reactions and insertion | Custom community emoji, recents and actual reaction persistence |
| `messenger` | Inbox hierarchy, conversation rows, composer and bubbles | Existing requests, membership, recovery, drafts and delivery semantics; no simulated replies |
| `file-upload` | Screenshot selection and message/post image affordances | Existing MIME/size validation, private uploader and draft-only review |
| `profile-card` | Hover identity and profile action hierarchy | Real member fields, privacy, follow/block and visible record restrictions |
| `native-profile-screen` | Reference for compact profile cover/identity handoff | Web routing and privacy; no native gesture rewrite |
| `native-feed-card` | Reference for restrained post action feedback | Existing single-click activation and duplicate-request protection |
| `native-chat-thread` / `native-comments-sheet` | Reference for replies/reactions and narrow layouts | Keyboard/scroll/context behavior remains web-native |
| `team-invite` | Search results, membership and invitation progress presentation | Existing username search, actual permitted recipients, no email-invite behavior copied |
| `onboarding-modal` / `animated-step-form` | Member rules/channels/notifications setup | Rules acceptance, existing step state and save semantics |
| `empty-state-search` / `empty-state-inbox` / `empty-state-archive` | No-result, empty inbox and saved content states | Real empty/loading/error information and working recovery actions |
| `data-table-directory` | Community member/role list density reference | Existing permissions, ownership and actions; no fictitious people/presence |
| `file-manager-workspace` | Watchlist selection/action hierarchy reference | Existing actual selection/grouping/share/export behavior |

## Per-page and control inventory

All rows: inventory PASS. Implemented component families and source verification
are recorded below. Root's route-frame and selected interaction evidence is in
the final checklist. Controls separated by commas belong to the same repeated
component/state family; a frame does not verify each listed interaction state.

| Route / surface and source owner | Displays and controls inventoried | BEUI match | Protected behavior / required states |
| --- | --- | --- | --- |
| `/feed`, `app/feed/page.tsx` | Header, Explore, saved actions, Latest/Top/Picks/Following route links, sport select, stories when enabled, composer, post list, empty suggestions, guest registration endpoint | tabs, `animated-select`, `empty-state-inbox` | Preserve filter/sport URL, blocked users, MLB flag, anonymous limit, real next-page cursor |
| `FeedList`, `ProfilePostList` | Post loading placeholder, caught-up/no-post state, manual Retry, intersection pagination | `empty-state-inbox`, button-stateful | Preserve generation/account-switch and duplicate-page guards, visible retry |
| `FeedComposer` main | Take/Pick/Poll modes, author identity, content/mention textarea, character remainder, sport selection, Public/Followers audience, group audience, submit | tabs, `animated-select`, `animated-dropdown`, button-stateful | Session gate, upload guard, 500-character limit, original submit conditions, group privacy |
| `FeedComposer` media/poll | Photo upload, emoji, GIF, spoiler toggle, remove media, upload progress/error, poll options add/remove, duration buttons, close poll | `file-upload`, `emoji-picker-panel`, button-stateful | Existing accepted formats/size, 2-4 actual poll options, end time, disabled submission while incomplete |
| `PickComposer` | League buttons, matchup select, player search/results/change, market select, side select, sportsbook select, Add leg, remove leg, lower/higher milestones, close, screenshot import | `animated-select`, `file-upload`, button-stateful | Same sport/book lock, max 30 legs, duplicate choices, loading/missing markets, real prices and roster imagery |
| `PickScreenshotImport` | Choose/replace screenshot, cancel reading, recognized/pasted text disclosure, league/book selects, retry listings, selection match/edit/remove, current listing confirmation, milestones, Add to draft | `animated-modal`, `file-upload`, `animated-select` | Abortable local OCR, MIME/size/text validation, exact match and changed-line warnings, draft-only footer; never auto-post |
| `FeedComposer` wager | Optional amount, computed win display, final Post | input, button-stateful | Existing odds/payout calculation, positivity check and no wagering execution |
| `PostCardClient`, all feeds | Repost context, member/profile hover, verified/badges, handle/time, private status, league mark, content, image, spoiler cover, actual evidence cards | `profile-card`, `native-feed-card` reference | Keep content/link semantics, actual post identity, spoiled content hidden until reveal, private-share exclusions |
| Post action menu | More, Edit, Delete, Report, Not interested, Mute author, Block, Copy link | `animated-dropdown` | Preserve own-author and public/private branches, auth gate, actual suppression/report actions |
| Post edit | Textarea, emoji/GIF, Cancel, Save and progress/error | input, button-stateful | Existing edit ownership, length checks and state recovery |
| Pick/parlay display in post | Team gradient, player headshot, team/league mark, selection/market/line, leg list, sportsbook mark/name, price/wager/result, tail context | existing sports cards plus BEUI surface tokens | Do not alter source math, results or actual data; keep long leg content reachable |
| Poll in post | Every vote option, count/percentage, selected state and ended state | button-stateful | One actual server vote, guest behavior, real counts/end time |
| Post footer | Reaction pills/add picker, comments load/open/count, repost/tail, quick like, bookmark, share | `emoji-picker`, button-stateful, `morphic-tooltip` | Actual persisted reactions, request guard, private exclusions and signup gates |
| Comment tree | Top/Newest sort, author identity/time/badges, text/media, reply, like/unlike, show/hide replies, pending and load error | `native-comments-sheet` reference, `emoji-picker` | Existing tree ordering/nesting, real counts and request protection |
| Comment actions/composer | More, edit/delete/report/block, textarea, emoji/GIF, Cancel, Post/Save/Reply | `animated-dropdown`, input, button-stateful | Owner-only edits/deletes, root/reply semantics, pending disable and error recovery |
| `/posts/[id]` | Back to Feed, post detail with full comment controls | existing card plus BEUI controls | Private metadata/OG safeguards, MLB visibility, real route and enriched interactions |
| `/hashtag/[tag]` | Tag heading, matching posts, empty state and feed navigation | existing card, `empty-state-search` | Existing tag query and visibility filtering |
| `/picks` | Sport route filters/real league marks, Post a pick, saved actions, trending rail with real author/player/book, latest cards, empty action | tabs, `native-feed-card` reference | Existing visible sports, blocked authors, actual trending ordering and counts |
| `/bookmarks` | Community navigation, saved heading/count, Explore, saved post cards and empty action | `empty-state-archive`, existing card | Basic tier/auth gate, actual current-user bookmarks, hidden MLB restrictions |
| Watchlist panel (`WatchlistPanel`) | Open/close, active/archive views, player research links, per-leg selection, remove, select all, clear selection, clear list, share selected, post selected, restore/archive state, posted confirmation open/dismiss | `animated-modal`, checkbox, button-stateful, `file-manager-workspace` reference | Original player hrefs, selection identity, grouping/league/book restrictions, archive rules and actual ownership |
| My Picks (`MyPicksPanel`) | Open/close, Active/All tabs, actual cards, Retry, Load more, empty Open Watchlist | `animated-modal`, tabs, button-stateful | Existing saved-pick query/results, current-user filtering and limit growth |
| `PostBetModal` | Exact leg summary, optional wager, Public/Followers/Only me audience, close and submit/progress/error | `animated-modal`, input, `animated-select` | Serialized submitting ref, no close during irreversible request, actual draft/visibility and payout behavior |
| `ShareWatchlistModal` | Empty/blocked state, page previous/next, image preview/retry, native share, download/copy and busy/error | `animated-modal`, button-stateful | Server image generation, exact page partitioning, actual share/export and privacy gates |
| `ShareImageModal` | Close, real post preview, native share, image download/copy, copy link/manual copy, social destination actions, failure/retry | `animated-modal`, button-stateful | Existing Web Share fallback and secure external intents, no private-content sharing |
| `ReportModal` | Close, reason radios, optional details, submit, pending/success/error | `animated-modal`, input, button-stateful | Existing moderation target/reasons and duplicate-submit guard |
| `EmojiPicker` | Open, search/clear, recent emoji, standard/custom result, close | `emoji-picker-panel` | Preserve real custom emoji mapping, recents, insertion versus reaction callbacks |
| `GifPicker` | Open/close, search/clear, categories, recent/results selection, load more/retry, upload, URL add, tool disclosure | `animated-modal`/popover, `file-upload`, input | Existing Tenor attribution, real endpoint, upload validation, invalid URL error and message/private uploadKind |
| Mention input/profile hover | Textarea/listbox results, keyboard selection, real member identity, profile open | `profile-card`, `morphic-tooltip` | Existing mention resolution, blocked-user privacy and click/touch alternative |
| `/profile/[username]` | Cover/portrait, verification/badges, private/blocked state, display/handle/bio/location/date/links/books, stats, achievements/favorites | `profile-card`, `native-profile-screen` reference | Existing private record/win-rate visibility, real user/provider links, author identity on reposts |
| Profile navigation/actions | Posts/Picks/Reposts route filters, Edit profile, Follow/Unfollow, Message, store/community links, Share profile/More/Block | tabs, `animated-dropdown`, button-stateful | Current-user ownership, self-action restrictions, blocked visibility, clipboard/native share fallback |
| Profile stats/favorites | Real stat numbers, favorite teams/player headshots, favorite toggle, picker league/team/player search/add/remove/retry | checkbox/select/button-stateful | Existing per-sport limits, actual catalog, MLB access and no fabricated stats |
| `/explore` | Real league/game research links, community/person rows, follow buttons, trending topics/picks and destinations | `profile-card`, `empty-state-search` | Root owns sports research sections; this agent owns people/follow/communities only, preserve real destinations |
| `/messages` and `MessageInbox` | Inbox/Direct/Groups/Requests tabs with keyboard roving, scoped search/clear, direct/group preview identity, unread/date, open conversation, Accept/Decline/progress/retry | `messenger`, tabs, input, button-stateful | Requests stay separate until successful acceptance; no simulated message/unread state |
| `/messages/new`, `NewDMForm` | Inbox back, Direct/Group mode, group name, selected chips/remove, member search/clear, results, retry, create group, forward branch | `messenger`, `team-invite`, input | Recipient restrictions, 19-person max, min 2 group members, real forward destination, request state and duplicate guard |
| `/messages/[username]`, `DMRoom` | Inbox back, partner profile/portrait, conversation tools, connection recovery, bubble/reply context, Seen/time, media retry, latest/unseen jump | `messenger`, `native-chat-thread` reference | Actual message/history permissions, scroll recovery, preserve user position and no synthetic delivery status |
| Direct message actions | Reply, More, emoji reaction, pin/unpin, forward, own edit/delete | `animated-dropdown`, `emoji-picker` | Own-message gates, server outcome and existing request serialization |
| Direct composer | Reply/edit banner + cancel, media preview/remove, textarea, image upload, emoji/GIF, Send, unsent drafts insert | `messenger`, `file-upload`, input/button-stateful | Draft persistence/account scoping, failure recovery, sending/uploading disable, Enter/Shift+Enter semantics |
| `DMConversationTools` | Search/Pins/Media tabs, message query, result jump, media jump, close and empty states | tabs, input, `empty-state-search` | Actual local history/pinned IDs, scroll target and original sender content |
| `/messages/group/[id]`, `GroupDMRoom` | Inbox back, group/member portraits, settings, mute/unmute, leave, add member query/results, owner removal, status/reconnect | `messenger`, `team-invite`, `animated-dropdown` | Owner/membership boundary, actual groups, existing add/remove eligibility, no real actions during review |
| Group DM content/composer | Reply context, reaction row, reply/edit/delete, edit/reply cancel, image/remove, textarea/upload, emoji/GIF, Send, drafts/latest | `messenger`, `emoji-picker`, `file-upload` | Original message owner checks, 1000-char validation, upload limits, recovery and draft semantics |
| `/community` | Redirect to `/groups` | No replacement | Preserve canonical redirect and existing legacy links |
| `/groups`, `CommunityDirectory` | Your communities/Discover, search, access/sport selects, result count, clear filters, invitation cards, real covers/logo/price/access, open/chat, spaces disclosure | tabs, input, `animated-select`, `profile-card` | Collection grouping, current membership/invitation, real product prices, no fake presence or duplicated community cards |
| `CommunityEntry` | Back, real community identity, membership/invitation state, View membership with real price, invitation response, sign in | `profile-card`, button-base | Existing paid/invite gate and product URL, no altered pricing/subscription checks |
| `/groups/[slug]` | Actual cover/logo/sport, privacy marker, member count/stack/role marks, Manage, join/leave/manage membership, Invite, Preferences, pending invitation, locked state | `profile-card`, `animated-modal`, button-stateful | Existing member/owner/paid access, public feed guest link, billing notice and creator product link |
| `GroupJoinButton` / `GroupInviteResponse` | Join/Leave, Manage membership, billing note, Accept/Decline with progress/error | button-stateful | Existing confirmation and invite RPC, leaving does not cancel billing, no real mutation during review |
| `GroupInviteModal` | Open/close, member query/search, actual member results, Invite/Invited, no-results/error/pending | `animated-modal`, `team-invite`, input | Existing current-user exclusion and allowed invitation semantics |
| `GroupMemberOnboarding` | Open/close, progress, rules acceptance, per-channel checkboxes, flair field, notification radios, Back/Continue/Finish | `onboarding-modal`, `animated-step-form`, checkbox/input | Accepted rules and permitted channel IDs, initial preferences and actual save, no accidental auto-completion |
| `GroupWorkspaceTabs` | Posts/Picks/Chat with keyboard roving and URL preservation | tabs | Current view URLs, post pagination and member-only chat boundary |
| `GroupChannelWorkspace` | Section/type labels, actual channel list, current selection, channel descriptions/content | `messenger` rail reference | Existing channel-level permission filtering and real hrefs |
| `ChatRoom` | Actual author/image/content/time, reply context, reactions, Reply/Edit/Delete/Remove, reconnect/latest, media retry | `messenger`, `emoji-picker`, `native-chat-thread` reference | Read-only/staff and moderation boundaries, membership/channel ownership, real message recovery |
| Community chat composer | Reply/edit cancel, media preview/remove, textarea/upload, emoji/GIF, Send, unsent drafts, guest/staff-only notice | `messenger`, `file-upload`, button-stateful | Existing readOnly/current-user gates, uploadKind, length limit, drafts and submit prevention |
| `/groups/create` and Studio's `CreateGroupForm` | Legacy route verifies sign-in/owned offer then redirects to Studio; live form has banner/avatar upload + clear, name/description, icon selection, league selection, access product select, Studio back, Create/progress/success open | input, `file-upload`, `animated-select`, button-stateful | Existing redirect, creator eligibility and product ownership remain; original image validation/create behavior unchanged |
| `/groups/[slug]/settings` | Back, Overview/Channels/Roles/Members jump links and permission-scoped forms | tabs/pill navigation styling | Existing owner and capability calculation; CreatorDiscordSetup remains creator agent's source |
| `GroupSettingsForm` | Name/description/rules, league choices, banner/avatar upload, save, danger delete/confirm/cancel | input, `file-upload`, button-stateful | Image validation, owner save and explicit destructive confirmation, no actual delete during review |
| `GroupChannelManager` | New icon/name/description/type, Create, edit each channel, save/cancel, delete/confirm/cancel | input, `animated-select`, button-stateful | Existing channel type values, primary-channel deletion protection and permission gates |
| `GroupRoleManager` | New/select role, name/color, permission toggles, member assignment, channel allow/deny/inherit overrides, Save/Delete | input, checkbox, `animated-select`, `data-table-directory` reference | Default-role protections, actual permissions/overrides and assignment RPCs |
| `GroupMemberManager` | Member search, identity, system role select, remove, empty/error/progress | input, `animated-select`, `data-table-directory` reference | Owner protected; system-role change only when permitted; original direct remove handler unchanged |
| Stories, flag-gated | Create link, author/story open, sequence progress, play/pause, close, previous/next, failed-media retry | `native-stories-viewer` reference, button-base | Feature flag stays unchanged; actual media/time, reduced-motion and pause remain |
| `/stories/create`, `CreateStoryForm` | Sport, Text/Image mode, content, existing background options, upload, post | tabs, input, `file-upload`, button-stateful | Existing story entitlement/flag, upload validation and actual expiration |
| Route loading/error files | Feed, Explore, Profile, Bookmarks, Messages, Community/Groups loading; reset/retry errors | existing PageState plus `empty-state-*` | Preserve framework boundaries, helpful visible error/retry and no untrue success state |
| `/notifications`, `NotificationsList` | All/Unread/Mentions tabs, unread count, Mark read, Clear with existing confirmation, day sections, mark-section-read, actual actor/team/custom emoji, internal destination, dismiss single/group, empty/error rollback | `notification-panel`, actual licensed tabs/button | Root assigned this surface after initial inventory; all read/delete queries and exact current-user scope unchanged |
| `/channels`, `/channels/[slug]` | Membership/empty state, real room cards/links, channel rail, return link, current room identity/member count and shared ChatRoom | `messenger`, existing product surfaces | Basic/global access and each community's independent permission checks unchanged; real ChatRoom receives the scoped adaptation |

## Initial findings and shared requests

1. HIGH, R-03/R-39: source contains many local icon/action sizes below 44px
   (favorite-chip removal, selected-image clear, Watchlist confirmation dismiss,
   several inline close buttons). Existing global selectors may enlarge them;
   rendered hit boxes need root inspection. Use supported button wrappers or
   local scoped hit areas; do not make a blanket global selector here.
2. MEDIUM, R-27/R-34: there are multiple ad hoc inset field, action and modal
   treatments across otherwise connected flows. Core BEUI wrappers should bring
   consistent theme/error/disabled/focus treatment while keeping controlled values.
3. MEDIUM, R-32/R-39: existing native details, FloatingSurface, ModalSurface,
   listboxes and tab roving already supply useful semantics. Replace only after
   confirming the BEUI equivalent preserves focus return, portals and keyboard
   operation. A cosmetic improvement does not justify behavior regression.
4. MEDIUM, R-03/R-35: long player markets, community names, usernames, role
   override labels, private messages and parlay legs need mobile/intermediate
   width checks. Use min-width:0 and wrapping at content tracks, never hide
   overflow to conceal content.
5. LOW, R-01/R-15: retain actual player/team/book imagery and team gradients in
   pick cards; keep neutral conversation surfaces so the selection remains focal.
   Do not add gradients or fake art to generic empty/message states.

Root delivered the licensed shared wrappers. This pass uses `ui/button`,
`SiteInput`, `SiteSelect`, licensed `motion/tabs`, and the actual licensed
`emoji-picker/emoji-grid`. Existing `FloatingSurface`, `ModalSurface`, global
tooltip and MemberAvatar remain root-owned. The parent explicitly delegated
emoji grid adaptation and NotificationsList after the initial inventory.

## Implemented source and control families

- `MemberJourney.module.css` scopes messenger/profile-card composition to the
  real DM, group DM, community chat, new conversation, Feed composer/post,
  profile, saved drawers and group forms. Conversation reading uses native
  surfaces and real member portraits. Selected state and sports artwork retain
  their product meaning. Phone chat gives the MentionInput wrapper a full row;
  controls retain a separate usable toolbar. Message actions remain reachable
  with touch and keyboard. Root retains overlay/layer/motion ownership.
- Real BEUI controlled selects now cover Feed sport, community access/sport,
  pick matchup/market/side/book, screenshot league/book, post audience, group
  product access, member roles, channel types and role permission overrides.
  Exact empty values, started-game disablement and same-book/sport locks remain.
- Real BEUI inputs cover inbox/member/community/player/GIF/emoji search and
  optional wager. Existing input handlers and data queries remain in place.
  Primary post/comment/follow/invite/group-save/story/share and chat-send actions
  use the shared licensed button. Native content controls keep their semantics
  and receive the shared styles and scoped target corrections.
- The licensed emoji grid renders the existing catalog, custom image shortcodes,
  group labels and persisted recents. It uses no demo dataset or seeded activity.
  The additive generic item/render adapter avoids inventing catalog metadata.
  Grid row measurement, cell targets and the standalone picker sizing all use
  44px. Keyboard roving, search return and custom images work with the same
  `onSelect` callback. No backend reaction or message operation changed.
- `ReportModal` now consumes the existing ModalSurface for focus containment,
  Escape and focus return. Its reasons, submit payload and success/error paths
  remain. The close/submit controls use shared buttons and details have a label.
- Community role overrides reflow with visible View, Send and Moderate labels
  on phones. Member lists keep bounded identity tracks, 44px role/removal
  controls and the owner/permission checks. Existing save/delete handlers remain.
- Story feature flags, previews, duration, pause and failure retry remain. Story
  sport/mode/submit controls and viewer actions use the shared controls/targets.
  Share previews, private-post exclusions, manual copy, image errors, image-page
  partitioning and native-share fallbacks remain explicit.
- Notifications use actual licensed tabs/buttons and a readable actor-led list.
  Unread status is also exposed as text for assistive technology. Day grouping,
  combined follows, destination sanitization, confirmation and rollback logic
  are preserved. TopBar source remains root-owned and was not edited here.

Dormant/limited states: `social/PostCard.tsx` has no consumers found; actual
routes all use PostCardClient, so dormant source was retained without inventing
a live path. Stories remain flag-gated. SlateEdgeShareModal's research workspace
select was referred to root's research ownership. Missing/private media is not
replaced with generated art. No real notifications, messages or uploads were sent.
Retired `/blog`, `/forum`, `/pages`, `/events` legacy form routes remain excluded
and unreachable through their intentional redirects. No feature was revived.

## Native control decisions and styling manifest

Final source scan after the Pressable sweep: the active social/chat/groups/profile
components, saved-pick components and owned page routes have zero raw `<button>`
tags and zero raw `<select>` tags. Existing regular action buttons now use
`ui/Pressable` where their original classes/dimensions/implicit type must remain;
primary and newly composed controls use `ui/button`. All attributes, request
handlers, refs and existing explicit/implicit type choices were preserved.
This is a source inventory result, not a click-through claim.

Remaining raw button tags found: three in dormant, unconsumed `social/PostCard.tsx`
(retained without inventing a route), and two in root-owned shared `UserBadges.tsx`
(reported to root). No heavy research market/rung table was converted here.
The pick composer's existing bounded draft-leg controls retain their same limits.

| Native control retained | Exact component families | Reason and styling coverage |
| --- | --- | --- |
| File inputs | FeedComposer, ChatRoom, DMRoom, GroupDMRoom, GifPicker, PickScreenshotImport, CreateStoryForm, CreateGroupForm, GroupSettingsForm | OS chooser, existing MIME/size/upload ownership validation and abort/reset handlers; presentation triggers use shared controls |
| Multiline textareas | MentionInput, CommentComposer, PostCardClient edit, PickScreenshotImport text, CreateStoryForm, CreateGroupForm, GroupSettingsForm, ReportModal | Caret/composition, resize and existing draft/length/ref semantics; shared theme and scoped surfaces/phone font sizes |
| Wager and poll text inputs | FeedComposer | Original numeric semantics, optional amount, exact poll option state and existing validation; scoped form surface/focus/target styling |
| New-conversation group name | NewDMForm | Existing length, selected member count and draft behavior; scoped46px input and phone reflow |
| Conversation search/member input | DMConversationTools, GroupDMRoom | Existing local-history search and permitted-recipient query timing;44px native field/control treatment retained |
| Favorite player query | FavoritePicker | Existing catalog/search, max-length and per-sport capacity disable; theme field and focus, hit-area corrections |
| Community profile fields | CreateGroupForm, GroupSettingsForm, GroupChannelManager, GroupRoleManager name | Existing native required/min/max-length constraints and controlled state; group-form/module theme and44px field rules |
| Checkbox/radio | Watchlist selection, member onboarding rules/channels/notifications, role permissions/member assignment, report reasons | Native checked/disabled/label semantics preserved; whole labelled rows supply44px+ hit areas. Root-authorized public agent tightened the Watchlist label directly |
| Color input | GroupRoleManager | Platform color picker retained;44px hit area and actual selected color/name preserved |
| Details/summary | DM action menu, UnsentDrafts, community spaces, role assignments/overrides, screenshot recognized text, community Discord disclosure | Native keyboard disclosure semantics retained; labels, focus and44px summary sizing verified by source, browser confirmation pending |
| Real links | Profile/member/post/research destinations, group/chat routes, share intents, product offer/access and membership management | Remain anchors/Next Links; exact destinations, subscription and owner checks preserved |

| Scoped stylesheet | Applied surfaces and purpose |
| --- | --- |
| `social/MemberJourney.module.css` | DM/group/channel messenger reading surfaces, full-size actions, phone composer reflow including MentionInput wrapper, post/comment/composer/profile/form/saved/story targets |
| `social/FeedSportFilter.module.css` |98px single-line Feed sport trigger with44px height and compact padding; fixes root's observed390px phone wrap |
| `social/EmojiPicker.module.css` | Existing picker wrapper/search and custom imagery around the licensed virtualized44px grid |
| `social/NotificationsList.module.css` | Actor-led rows, readable timestamps, accessible unread text, full-size dismiss/filter/actions in both theme tokens |
| `social/PickScreenshotImport.module.css` | Correct flex sizing for the real sportsbook mark plus the BEUI controlled select |
| `groups/CommunityDirectory.module.css` | Responsive search/access/sport field tracks and consistent card/action radii |
| `groups/GroupRoleManager.module.css` | Visible permission labels and responsive override rows; field/color/summary target corrections |
| `groups/GroupMemberManager.module.css` | Bounded member identity, real role selector and separate removal track across phone/desktop |
| `groups/GroupMemberOnboarding.module.css` | Setup/preferences and footer actions enlarged to44px |
| `profile/FavoritePicker.module.css` | Existing catalog layout retained; minimum44px target areas |

New style blocks use multiline source. Original unrelated minified rules were
retained; no shared global CSS, layout or token file was edited by this agent.
Root observed phone Light Feed/comments/badges/inbox render, then reported Feed's
wrapped All sports label and the inbox's inherited black inset input border.
Both local corrections are applied; their final browser recheck remains root's
responsibility. The shared SiteInput root also inherited legacy native `.ss-input`
styling; root was informed so its general wrapper reset can cover all domains.

Root's later phone sweep reported the community search input at 355×43px and
the creator profile About tab at 34×44px. Local rules now give the community
search field a 46px border box with an input minimum height of 44px, and creator
section links a minimum width of 44px. Search handlers and section destinations
are unchanged. These two source corrections await root's browser measurement;
the old-build captures are not verification of the corrected build.

A further root phone sweep measured group settings section links at 83×34px,
and the group member, inbox and new-conversation searches at 329×43px.
The settings route now has a local 44px minimum on both link dimensions; its
existing equal-width navigation layout is retained. The three SiteInput callers
now request a 46px field border box and 44px input minimum without changing
their width constraints, labels, queries or actions. Hidden 1px upload inputs
remain clipped behind their visible upload controls. These measured corrections
are implemented and source-frozen, with browser remeasurement still pending.
Follow-up validation passed: scoped ESLint on all four touched TSX callers,
`npx tsc --noEmit --incremental false`, and both existing inbox view/request
recovery checks. The local diff check passed with tracked CRLF treated as line
endings. No new test or behavioral assertion was introduced for these size rules.

## Verification plan and current ledger

| Check | Current state | Evidence / next action |
| --- | --- | --- |
| Domain source and control inventory | PASS | Source routes/components above inspected with rg and direct reads |
| Exact licensed catalog mapping | PASS | Registry keys/descriptions inspected, no credentials used |
| Application source edits | IMPLEMENTED, source FROZEN | Component families above; selected root browser interactions recorded below; backend/schema/API/model source unchanged |
| TypeScript | PASS at last completed run | `npx tsc --noEmit --incremental false`; default incremental invocation could not write tsconfig.tsbuildinfo under this sandbox |
| Scoped lint | PASS with one warning | No errors. Licensed TanStack useVirtualizer triggers React Compiler incompatible-library warning; rule remains enabled |
| Existing social/member invariants | PASS, final focused batch 72/72 | Zero failures/skips; the separately reported stale retired-navigation contract is outside this focused batch |
| Licensed emoji interaction | PASS | New `social-emoji-picker.test.mts`: Unicode/custom choice, retained recents, close-on-choice and search/grid keyboard return |
| Browser light/dark route frames and selected phone interactions | RECORDED, limited to observed states | Root sole browser operator; route frames cover themes; interactive checks below are specific to their recorded theme and viewport |
| Real communications/payments/production writes | NOT RUN | Outside this agent's task, no certification claimed |

The expanded batch's remaining `unified-social-flows` expectation requires
CommunityMore to include retired `/forum`, `/pages`, `/events`, `/blog` links.
CommunityNav has no task diff and already omits these per workspace context.
This assertion was reported to root for navigation ownership; it was not hidden
or rewritten here. The social-workflow harness needed `.module.css: empty` in
its esbuild loader after scoped CSS imports; all behavioral assertions remained.
The new emoji test initially had a .mts JSX parse error and then incomplete
JSDOM size/storage fixtures. Both fixture issues were corrected; the product
grid and its recents/selection assertions were retained.
After the final Pressable source sweep,72 focused interaction/privacy/recovery
checks passed together (zero failures/skips). These include real isolated
message drafts/reconnect/late-response behavior, comment keyboard/serialization,
custom emoji/recents, inbox request recovery, screenshot review/cancel, private
Watchlist post confirmation and share-image/page/account-switch behavior.
Watchlist share harness mocks were extended only for the new button's Loader2
import and the Node server-only marker; all six share/account assertions passed.
Production component lint reported zero errors and the one documented licensed
virtualizer warning. Including the old social-workflow harness itself in an
extra standalone lint command surfaced39 unchanged explicit-any violations in
that legacy test fixture. No rule was disabled and the fixture was not broadly
refactored for cosmetic work. Scoped source lint retains unrelated pre-existing
bulk suppressions using the documented pass-on-unpruned-suppressions option.
The broader earlier source batch still contains the separately reported stale
retired-navigation assertion and is not described as fully green.

## Final social checklist and observed browser evidence

App source is frozen. The final focused run passed 72/72 checks with zero failures
or skips across social workflow repair, licensed emoji, inbox views, mobile
comments, screenshot review, Watchlist confirmation/share pages, group workspace,
member identity and share-image behavior. Scoped component/new-emoji-test lint
passed with zero errors and the documented TanStack virtualizer warning. No rule
was disabled. TypeScript was not rerun during root's active optimized build;
the last completed `npx tsc --noEmit --incremental false` passed after the local
touch-size changes. No app source, commit or push was made in this final check.

Root's receipts are in the original workspace's
`outputs/beui-20261212/interaction-receipts.json`. These are observed browser
interactions, separate from the isolated automated fixtures above.

| Surface | Root interaction actually observed | Evidence and limits |
| --- | --- | --- |
| Feed, phone Light, 390×844 | Opened first-post badges and closed them; opened 12 Comments and inspected the inline composer/pick cards | `phone-light-feed-comments`, 02:42:33 UTC; no page overflow |
| Comment emoji, phone Light, 390×844 | Opened the actual emoji picker, chose fire, saw picker close and emoji enter the existing comment composer with focus restored | `phone-light-comment-emoji`, 02:43:14 UTC; no comment sent |
| Pick builder, phone Light, 390×844 | Chose NBA, NYK @ BOS, Tatum, Points 25 and FanDuel -110; added one leg to the local draft | `phone-light-pick-builder`, 02:45:20 UTC, with exact displayed price confirmed by root; no post sent |
| Direct Messages, phone Dark, 390×844 | Opened reply, searched the conversation, opened Pins and Media, closed tools/cancelled reply and entered a local draft | `phone-dark-message-compose`, 02:47:27 UTC; no message sent and no page overflow |

`release-browser-receipts.json` separately records desktop/phone Light/Dark
route frames for Feed, Picks, Bookmarks, profile, Explore, Messages/new/direct/
group, and community/group/settings routes. Those frames cover the themes and
page layouts shown in the receipts. They do not establish that every picker,
menu, overlay, error, empty state or draft interaction was opened in all four
layouts. Intermediate widths, unrecorded interactive states and the corrected
touch-target remeasurement remain pending unless root records later evidence.
No live communications, payment, membership or upload operation was performed
by this agent; local draft construction is not a publish/send verification.

React review: no new data fetching, polling, effects that copy derived data,
CSS-in-JS library, source-math changes or synthetic activity. Existing dynamic
pick/OCR boundaries and serialized handlers remain. Semantic/native control and
portal adapters are reused. Browser checks, contrast, long-content wrapping,
safe-area clearance and reduced-motion appearance remain root's live review.

Relevant existing checks discovered in `hub/scripts`: `feed-pagination-ui`,
`block-visibility`, `search-block-race`, `social-route-visibility`,
`member-identity-ui`, `member-badges-recovery`, `profile-metadata-privacy`,
`watchlist-player-link`, `research-saved-actions`, `watchlist-post-confirmation`,
`watchlist-share-render`, `watchlist-share-pages`, `mobile-social-interactions`,
`modal-surface-keyboard`, `group-workspace-mobile`, `share-image-modal`,
`community-unified`, `community-channel-entry`, plus messaging/draft and private
sharing checks selected after the exact changed files are known. Test discovery
is in scripts, not a `hub/tests` directory.
