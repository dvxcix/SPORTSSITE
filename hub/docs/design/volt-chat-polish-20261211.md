# VOLT cards and shared loading

## Direction

This pass extends the existing SlipSurge interface. Members research a game,
compare a player and return to the board. The chat must look like those boards:
real headshots, team and book marks, distinct team palettes and readable prices.
It must keep the owner's VOLT silhouette, not introduce generated branding.

Reading this as a sports research conversation for SlipSurge members, in the
existing iOS-inspired visual language: ENERGY 2 / RHYTHM 2 / MOTION 1.

Domain: game slate, player, team, book, opening price, public picks, share change.
Color world: SlipSurge lime, dark court surfaces, light canvas, team primary and
secondary colors, green/red movement. Those semantic colors remain distinct.
Signature: team-colored portrait headers followed by the same pick/share/price
components used on the research boards, inside the owner's animated Spark chat.

Reject generic chatbot bubbles containing text-only summaries; reuse real
research artifacts. Reject new invented artwork; keep the existing asset URLs.
Reject decorative page-wide gradients; use team gradients at player/matchup
identity boundaries. The dark scrim behind player names gives consistent
contrast in both themes without muting the whole portrait.

## Component decisions

Intent: find and compare a game/player without leaving the conversation.
Hierarchy: player portrait and name identify the subject; prices and separate
team/category changes follow; source dates stay in the existing Details control.
Palette: existing sportTeamArtwork colors, theme surfaces and semantic movement.
Depth: one modal elevation, contained portrait/price surfaces, light image shadow.
Surfaces: theme canvas, conversation surface, inset composer; no new global skin.
Typography: incumbent site font; 17px player names, 14-15px conversation copy,
12px secondary controls. Phone composer/search fields use 16px to prevent zoom.
Spacing: 4px base, 24px desktop transcript, 16px phone transcript, 44px controls.

Saved chats gain a labelled search and current conversation title. Completed
turns are memoized so typing and later streamed text do not rebuild every old
research card. Opening a chat no longer waits for a noncritical preference save.
The saved My Picks and Watchlist hosts load on first use. Closed My Picks does
not query on mount/focus/update or hold a posts subscription; reopening fetches.

## Reference evidence

Uizze ui-taste polish, research and state/performance playbooks were read and
applied. No Uizze reference retrieval tool was available in this session; no
Uizze screenshot or native-app build inspection is claimed.

Mobbin images inspected for conversation organization only:

- [Raycast iOS saved chats](https://mobbin.com/screens/95efcfa0-8d13-4f05-a150-8e3b2a16d0a4): searchable history with plain conversation titles.
- [ChatGPT iOS history](https://mobbin.com/screens/2bc97dd2-3555-46a3-b7c2-ab2999dfa002): a distinct new-chat action and readable recents.
- [Notion iOS chats](https://mobbin.com/screens/15e84c82-9a6a-45f8-b13a-7bc58081b573): restrained list hierarchy. Its branding and bottom navigation were not copied.

The incumbent screenshot plus these constrained changes is the visual target.
No generated UI image, new logo, invented player image or pixel-perfect claim.
Local review fixtures remain explicitly labelled illustrative and use the real
production components. They do not prove live odds, paid billing or field speed.

## Verification

Optimized local review build and TypeScript pass. Fifteen focused functional
checks cover deferred hosts/first-click opening, closed-panel inactivity,
chat history filtering and preference latency, stream stop safety, research
links, watchlist posting, modal keyboard handling and admin/MFA boundaries.
Scoped lint passes. Browser evidence and release details are recorded below
after the desktop/phone, theme and interaction review.

Final browser pass:1440x900 desktop and390x844 phone, light/dark;768x1024 tablet.
All actual images loaded. Phone dialog client/scroll widths373/373; page390.
Header/send/footer targets44px or larger. Final tab console errors:zero.
Actual header actions, history search/no-match/open, new chat/send, Spark save
and animation toggle, usage/purchases-off, game books/markets, share tooltip,
market/source disclosures and player-to-Court handoff were exercised. My Picks
and Watchlist opened on their first click; Escape restored the original opener.
NFL team artwork and multi-book expansion also pass rendered-component checks.

154 unique checks pass (135 source checks,19 focused interaction/access checks).
Two initial research-action assertions expected the public teaser retired on
main; updated to the actual private-pilot boundary and lazy drawer/focus flow.
This does not reintroduce the retired teaser. Anti-slop gate: audit016 passes.

Evidence: outputs/volt-ui-polish-20261211 in the original workspace, including
desktop/phone theme captures, game-card capture, tablet capture and a hashed
visual-evidence.json. These are local review artifacts, not public product media.
No field performance percentage, live-data capture freshness or payment pass is
inferred from fixture screenshots. The entire site has not been recertified.

VOLT remains admin/MFA-only. Purchases stay off. No billing configuration,
production database, capture job, research calculation or archive cutoff changes.
The separate real renewal/recovery fixtures and overnight follow-up remain alive.

## Live release

Runtime source25e87a9d127ac1dabe0a11f212a31a21f5855917 pushed to canonical main.
Production dpl_3Hd2DhLxvQyc1rkCT6P3AbderDVo is READY on www.slipsurge.com.
ChatGPT browser verified real saved NBA player artifacts, the new history search,
larger portraits/team gradients/book marks and contained390px phone chat.
Visible artwork loaded; off-screen images remain lazy. Live tab console errors:
zero. No new model run or payment was submitted for this check.
Guest VOLT/admin/checkout endpoints each returned401. Live usage showed private
pilot and disabled purchases. No schema/billing grants/source captures changed.
Production screenshot: outputs/volt-ui-polish-20261211/production-phone-dark.jpg.
