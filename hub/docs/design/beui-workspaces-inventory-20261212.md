# BEUI account, creator and admin inventory · 12 December 2026

Scope: settings/member accounts; Creator Studio, creator discovery, public stores/offers and matrix marketplace; admin pages/components. Owner approved cosmetic uplift across all these surfaces. Group settings/member groups belong to social. Shared tokens/core controls/signed-in navigation/research belong to root. PublicSiteHeader belongs to public.

## Evidence and design intent

Baseline: 5a3360e93e7bec41e905f75c386091d45f97c0d7, codex/beui-member-journey, shared volt-ui-polish worktree. Read root/hub AGENTS.md. Sparse workspace context read via git show origin/main:docs/workspace/CONTEXT.md and README.md. Existing shared dirty dependency/core files preserved. Exact owner-supplied BEUI registry has 477 entries; licensed core JSON is in outputs/beui-20261212. No credentials accessed.

PASS means source inspected. Browser evidence is PENDING root, the sole browser operator. This inventory does not certify visual defects or interaction success. Root controls integration/release and separate private billing reconciliation.

The member maintains a research identity/preferences. The creator runs a research community and checks actual membership income. The administrator resolves actual operations/member issues. Identity, current status and primary action lead. Retain SlipSurge action green, dark pitch/light paper surfaces, real store covers/logos/member avatars, sport/book marks and Whop/Discord marks. Dense tabular work stays stable; motion explains menus, selections and dialog origin.

Domain: bankroll, research club, membership access, storefront, sportsbook, paid community, verification, moderation queue. Color world: SlipSurge green, pitch/charcoal, paper, sport identity and semantic risk. Signature: actual creator cover/logo with membership access state, real avatar decoration, sportsbook preferences. Rejected defaults: generic initials replacing artwork, identical cards for operational rows, repeating glowing panels.

## Safety and behavior boundaries

Retain server admin/user/MFA checks in app/admin/layout.tsx and settings/volt/page.tsx. VOLT admin-only, purchases OFF, allowance OFF. Settings persistence, validation, uncertain-save recovery, disabled states and auth redirects remain intact. Existing useDialog confirmations are application dialogs; preserve current messages, required reasons, cancellation and authorization.

Whop owns current subaccounts, verification, checkout and payouts. Preserve company/product ownership, price/billing periods, access restoration and test-account disabling. No fee changes, payment actions, provider writes, customer roles, jobs, DB changes or historical replay. Public data stays real, including performance/counts/imagery. Preserve paid access and archived-research boundaries.

## Exact BEUI mappings

IDs are exact local registry names, checked against the 477-entry catalog. Adopt surfaces/behavior through root wrappers. Never copy demo people, metrics, providers or mutation handlers. Core dependencies include @beui/button-base, @beui/button-stateful, @beui/input, @beui/checkbox, @beui/tabs, @beui/number-ticker.

| Exact ID | Application and adaptation | Status |
| --- | --- | --- |
| settings-profile | Settings/admin forms: real values, validation, sections, imagery, save/status | Catalog/source PASS; render PENDING |
| animated-select | Routes/timezone/launch/book/creator/admin filters: controlled values, disabled fieldsets/options, optgroups, GET submission | Catalog/source PASS; keyboard/touch PENDING |
| animated-dropdown | Publishing/admin row actions: current enabled/disabled actions and confirmations | Catalog/source PASS; render PENDING |
| animated-modal | CreatorDialog/avatar/admin nav/shared confirmations: focus trap/return, busy close protection, scrolling, reduced motion | Catalog/source PASS; render PENDING |
| dialog-command-palette | AdminCommandPalette: actual navigation/query/shortcut/focus | Catalog/source PASS; keyboard PENDING |
| morphic-tooltip | Useful existing status explanations: real facts, focus/touch access, no hover-only critical content | Catalog PASS; render PENDING |
| responsive-data-table | Offer performance/payout/admin: actual columns, all mobile values/actions reachable | Catalog PASS; render PENDING |
| data-table-directory | Discovery/admin members: real avatars/stores/current filtering | Catalog PASS; render PENDING |
| data-table-operations | Moderation/creator/member queues: current filters/counts/status/action safety | Catalog PASS; render PENDING |
| kpi-summary-card | AdminStatCard/creator summary: exact measures/windows, stable reduced-motion values | Catalog PASS; render PENDING |
| stacked-bar-chart | Actual funnel/available analytics: no fabricated timeline or stacked money | Catalog/source PASS; interaction PENDING |
| calendar-planner | ScheduledPostPlanner: existing dates/posts/permissions, no new drag-to-mutate | Catalog PASS; render PENDING |
| profile-card | Creator/store/offer/account identity: actual covers/avatar decoration/logo/marks | Catalog/source PASS; render PENDING |
| balance-card | Wallet/payout/membership: actual money/provider marks; real embeds authoritative | Catalog PASS; render PENDING |
| step-form-onboarding | StoreSetup: stored progress/free-paid/readiness/busy/retry/save-exit | Catalog/source PASS; flow PENDING |
| file-upload | Profile/store/badge/emoji/banner: existing MIME/size/uploadMedia contract | Catalog PASS; render PENDING |

## Baseline source findings

These baseline findings are addressed by the implementation receipts below; rendered verification remains root-owned and pending.

1. MEDIUM · R-03/R-35: native selects remain across account, creator and admin. Apply shared BEUI select preserving disabled fieldsets, groups and form submission. Server GET forms may need a small client adapter with unchanged query semantics.
2. MEDIUM · R-35/R-40: creator Radix dialogs and custom admin ModalSurface/palette use separate surfaces. Match BEUI continuity retaining focus/Escape/outside dismissal/busy protection. Visual parity awaits browser evidence.
3. MEDIUM · R-03/R-35: creator performance has a custom six-column ARIA div-table and funnel, alongside payout/admin HTML tables. Apply BEUI table/chart surfaces without inventing fields/points; mobile keeps every value/action reachable.
4. LOW · R-05/R-06: account overview, Studio summaries and admin forms use varied old surfaces. Align hierarchy around identity, save action and meaningful status.
5. LOW · R-23/R-28: real 2027 SlipSurge SVGs, Whop logo, MemberAvatar decorations, BookLogo, sportLogoUrl and creator store assets exist. Reuse them; do not generate or substitute logos.

These are source-confirmed implementation targets, not claims of rendered defects. AFTER mode and relevant cosmetic fixes are owner-authorized.

## Complete page and component ledger

183 TSX files, 75 page routes, 41 native select elements and 16 HTML tables. Counts are source syntax, not rendered control counts. API routes/libraries/migrations/jobs are excluded from app edits.

### settings

| File | Exact mapping / retained wrapper | Source controls | Evidence |
| --- | --- | --- | --- |
| hub/src/app/settings/account/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/blocked/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/connections/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/error.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/interests/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/loading.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/membership/CancelMembershipButton.tsx | balance-card, animated-modal | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/settings/membership/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/notifications/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/privacy/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/profile/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/research/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/security/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/settings/volt/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/settings/AccountDeletionControl.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/AccountSettingsForm.tsx | settings-profile | 2 form | BEUI source adapted; visual PENDING |
| hub/src/components/settings/AdminGeneralSettings.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/AvatarStylePicker.tsx | animated-modal | real avatar | BEUI source adapted; visual PENDING |
| hub/src/components/settings/BlockedUsersList.tsx | settings-profile | real avatar | Source PASS; integration/visual PENDING |
| hub/src/components/settings/ConnectedAccountsPanel.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/CustomCodeEditor.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/settings/DataExportControl.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/settings/InterestSettingsForm.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/MutedUsersList.tsx | settings-profile | real avatar | BEUI source adapted; visual PENDING |
| hub/src/components/settings/NotificationSettingsForm.tsx | settings-profile, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/components/settings/PrivacySettingsForm.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/ProfileForm.tsx | settings-profile | 1 form; real avatar; real book mark; real image | BEUI source adapted; visual PENDING |
| hub/src/components/settings/PushNotificationToggle.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/settings/ResearchPreferencesForm.tsx | settings-profile, animated-select | 2 select; 1 form; real book mark | BEUI source adapted; visual PENDING |
| hub/src/components/settings/SecuritySettingsForm.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/settings/SettingsIdentity.tsx | settings-profile | real avatar | Source PASS; integration/visual PENDING |
| hub/src/components/settings/SettingsSectionSelect.tsx | settings-profile, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/components/settings/SettingsShell.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/settings/VoltSettingsLink.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |

### creators

| File | Exact mapping / retained wrapper | Source controls | Evidence |
| --- | --- | --- | --- |
| hub/src/app/creators/[username]/page.tsx | profile-card | real avatar; real image | Source PASS; integration/visual PENDING |
| hub/src/app/creators/access/complete/CreatorAccessComplete.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/access/complete/page.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/apply/layout.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/apply/page.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/CreatorDirectory.tsx | data-table-directory, profile-card, animated-select | 1 select; real avatar; real image | BEUI source adapted; visual PENDING |
| hub/src/app/creators/loading.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/offers/[productId]/CheckoutButton.tsx | balance-card, animated-modal | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/creators/offers/[productId]/page.tsx | profile-card | real avatar; real image | Source PASS; integration/visual PENDING |
| hub/src/app/creators/page.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/payouts/page.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/payouts/PayoutSetupClient.tsx | balance-card, animated-modal, animated-select | 2 select; 1 table | BEUI source adapted; visual PENDING |
| hub/src/app/creators/studio/CreatorAnalyticsDashboard.tsx | kpi-summary-card, stacked-bar-chart, responsive-data-table | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/creators/studio/CreatorLaunchPanel.tsx | profile-card | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/creators/studio/CreatorPlatformPanel.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/studio/CreatorStudioClient.tsx | profile-card, animated-select | 3 select; 1 form; real image | BEUI source adapted; visual PENDING |
| hub/src/app/creators/studio/page.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/creators/studio/ScheduledPostPlanner.tsx | calendar-planner, animated-select | 4 select | BEUI source adapted; visual PENDING |

### creator

| File | Exact mapping / retained wrapper | Source controls | Evidence |
| --- | --- | --- | --- |
| hub/src/components/creator/CreatorCheckoutEmbed.tsx | balance-card, animated-modal | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorDialog.tsx | animated-modal | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorDiscordBrand.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorDiscordClaim.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorDiscordHealth.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorDiscordSetup.tsx | profile-card, animated-select | 2 select; real image | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorFunnelSignal.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorMembers.tsx | profile-card, animated-select | 1 select; real image | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorMembershipsList.tsx | profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorProfileEditor.tsx | profile-card | 1 form; real image | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorPromotion.tsx | profile-card, animated-dropdown | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/creator/CreatorPublishing.tsx | profile-card, animated-select, animated-dropdown | 1 select; real image | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorStoreSetup.tsx | step-form-onboarding, settings-profile, animated-select | 3 select; real image | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorWalletEmbed.tsx | balance-card, animated-modal, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/components/creator/CreatorWorkspaceShell.tsx | profile-card | real avatar | BEUI source adapted; visual PENDING |
| hub/src/components/creator/RestoreCreatorAccess.tsx | profile-card | route/shared content | BEUI source adapted; visual PENDING |

### marketplace

| File | Exact mapping / retained wrapper | Source controls | Evidence |
| --- | --- | --- | --- |
| hub/src/app/marketplace/[id]/page.tsx | responsive-data-table, profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/marketplace/error.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/marketplace/layout.tsx | responsive-data-table, profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/marketplace/loading.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/marketplace/page.tsx | responsive-data-table, profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/marketplace/sell/page.tsx | responsive-data-table, profile-card | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/marketplace/CreateListingForm.tsx | responsive-data-table, profile-card, animated-select | 2 select; 1 form | BEUI source adapted; visual PENDING |
| hub/src/components/marketplace/MatrixMarketplaceClient.tsx | responsive-data-table, profile-card, animated-select | 1 select; real avatar | BEUI source adapted; visual PENDING |
| hub/src/components/marketplace/MatrixMarketplaceDetailClient.tsx | responsive-data-table, profile-card | real avatar | Source PASS; integration/visual PENDING |
| hub/src/components/marketplace/SportMatrixMarketplace.tsx | responsive-data-table, profile-card, animated-select | 2 select | BEUI source adapted; visual PENDING |

### admin

| File | Exact mapping / retained wrapper | Source controls | Evidence |
| --- | --- | --- | --- |
| hub/src/app/admin/ads/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/audit/page.tsx | settings-profile, animated-select | 1 select; 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/badges/BadgeManager.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/badges/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/browserbase/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/changelog/ChangelogManager.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/changelog/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/contact-recap/ContactRecapStudio.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/contact-recap/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/content/blogs/page.tsx | data-table-operations | 1 table | Source PASS; integration/visual PENDING |
| hub/src/app/admin/content/posts/page.tsx | data-table-operations, animated-select | 1 select; 1 table; 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/content/reports/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/content/stories/page.tsx | data-table-operations | 1 table; real image | Source PASS; integration/visual PENDING |
| hub/src/app/admin/creators/page.tsx | settings-profile | real image | Source PASS; integration/visual PENDING |
| hub/src/app/admin/design-system/DesignSystemLab.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/design-system/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/discord/compose/ComposeEmbedForm.tsx | settings-profile, animated-select | 1 select; real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/discord/compose/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/discord/DiscordBotManager.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/discord/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/emojis/EmojiUploadForm.tsx | settings-profile, animated-select | 2 select; real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/emojis/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/error.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/events/page.tsx | data-table-operations | 1 table | Source PASS; integration/visual PENDING |
| hub/src/app/admin/fanduel-import/FanduelImportForm.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/fanduel-import/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/forum/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/groups/page.tsx | data-table-operations | 1 table; real image | Source PASS; integration/visual PENDING |
| hub/src/app/admin/hr-intelligence/HrIntelligenceClient.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/hr-intelligence/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/jobs/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/layout.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/live/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/loading.tsx | retain RouteLoading/RouteError with shared theme | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/market-dna/MarketDnaLab.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/market-dna/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/marketplace/page.tsx | data-table-operations | 1 table; 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/matrix-backtest/MatrixBacktestForm.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/matrix-backtest/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/media-privacy/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/media-privacy/repair.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/mgm-import/MgmImportForm.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/mgm-import/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/mlb-archive/page.tsx | data-table-operations, animated-select | 1 select; 1 table; 2 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/monetization/page.tsx | data-table-operations | 1 table | Source PASS; integration/visual PENDING |
| hub/src/app/admin/nfl-access/NflAccessManager.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/nfl-access/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/notifications/page.tsx | settings-profile | 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/pages/page.tsx | data-table-operations | 1 table | Source PASS; integration/visual PENDING |
| hub/src/app/admin/pikkit-import/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/pikkit-import/PikkitImportForm.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/pipeline-health/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/pipeline-health/PipelineRetryButton.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/product-audit/LiveQualityQueue.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/product-audit/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/product-audit/ProductAuditClient.tsx | settings-profile, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/app/admin/product-audit/RoadmapProgress.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/reports/page.tsx | settings-profile | 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/settings/ai/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/custom-code/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/email/page.tsx | data-table-operations | 1 table | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/features/FeatureRolloutManager.tsx | settings-profile, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/app/admin/settings/features/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/general/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/payments/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/settings/social-login/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/site-banner/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/site-banner/SiteBannerManager.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/app/admin/social-platforms/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/social-platforms/SocialPlatformManager.tsx | settings-profile | real image | BEUI source adapted; visual PENDING |
| hub/src/app/admin/users/banned/page.tsx | data-table-operations | 1 table; real image | Source PASS; integration/visual PENDING |
| hub/src/app/admin/users/deletions/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/users/online/page.tsx | data-table-operations | 1 table; real image | Source PASS; integration/visual PENDING |
| hub/src/app/admin/users/page.tsx | data-table-operations, animated-select | 2 select; 1 table; 1 form | BEUI source adapted; visual PENDING |
| hub/src/app/admin/users/verify/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/volt/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/whop-renewal-shape/page.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/app/admin/whop-renewal-shape/RenewalShapeForm.tsx | settings-profile | 1 form | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminCommandPalette.tsx | dialog-command-palette | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminCreatorActions.tsx | settings-profile, animated-dropdown | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminDeleteRowAction.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminDeletionActions.tsx | settings-profile, animated-dropdown | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminEmailTestButton.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminForumActions.tsx | settings-profile, animated-dropdown | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminGeneralSettings.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminKeyValueSettings.tsx | settings-profile | 1 form | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminPageActions.tsx | settings-profile, animated-dropdown | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminPageHeader.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminPostActions.tsx | settings-profile, animated-dropdown | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminReportActions.tsx | settings-profile, animated-dropdown | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/AdminShell.tsx | settings-profile, animated-select | 1 select | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminSidebar.tsx | animated-modal | real image | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminStatCard.tsx | kpi-summary-card | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminUserActions.tsx | settings-profile, animated-select, animated-dropdown | 1 select | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminUserRow.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/AdminUserSupportActions.tsx | settings-profile, animated-dropdown | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/CreatorManagementActions.tsx | settings-profile, animated-dropdown | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/CreatorOperationsConsole.tsx | data-table-operations, animated-select | 1 select; 1 table; real avatar | BEUI source adapted; visual PENDING |
| hub/src/components/admin/CreatorPromotions.tsx | settings-profile, animated-dropdown | real image | BEUI source adapted; visual PENDING |
| hub/src/components/admin/CustomCodeEditor.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/MonetizationSettingsForm.tsx | settings-profile | route/shared content | Source PASS; integration/visual PENDING |
| hub/src/components/admin/TerminateMembershipTool.tsx | settings-profile | route/shared content | BEUI source adapted; visual PENDING |
| hub/src/components/admin/WhopFeeSchedule.tsx | data-table-operations, animated-select | 1 select; 1 table | BEUI source adapted; visual PENDING |

## Style ownership and verification

Local CSS modules under owned roots may change. Shared global CSS/UI/premium primitives/dependencies, AccountMenu, ThemeToggle, general signed-in navigation, PublicSiteHeader and social group components belong to other workstreams; consume them, do not fork them.

| Check | State | Evidence / next action |
| --- | --- | --- |
| Source inventory/catalog IDs | PASS | Every owned TSX path and actual catalog mapping above |
| Guards/persistence review | PASS | Source reviewed; no mutations performed |
| Shared wrapper APIs | PENDING | Root supplies drop-in SiteSelect before select integration |
| Scoped lint/TypeScript | PENDING | After integration; distinguish unrelated failures |
| Meaningful local contract checks | PENDING | Existing tests only; exclude DB script and all operations |
| Wide/intermediate/mobile · light/dark | PENDING | Root's real data-filled browser checks |
| Keyboard/select/command/dialog focus/reduced motion | PENDING | Root interaction evidence |
| Live provider checkout/verification/payout | NOT EXERCISED | Cosmetic task does not authorize payment actions |
| Production release | NOT PERFORMED | Root integration/release responsibility |


## Implementation receipt · 12 December 2026

- Current owned inventory: 187 TSX files, 75 page routes. Four dedicated components added: AdminActionMenu, CreatorPerformanceTable, CreatorPayoutTable and CreatorFunnelChart.
- All 41 original select elements replaced by actual shared SiteSelect, plus one actual revenue-day inspector (42 total). Exact values, empty strings, grouped/disabled research destinations, server GET names/defaults and callbacks retained. No native select tags remain in the owned roots.
- 77 input instances use the licensed SiteInput: 16 primary settings inputs, 60 further standard inputs and the existing dynamic non-toggle admin key-value field. Native props/events/refs/validation remain intact.
- 149 buttons with explicit original button/submit/reset types use the actual licensed motion primitive with existing styling. The remaining 116 implicit-type buttons now use the shared Pressable wrapper, which assigns no type, default classes or dimensions. AST verification confirmed every pre-existing attribute/handler byte-identical across those 39 files, with zero type assignments. No owned native button tags remain. The earlier broad assignment proposal was rejected; this approved alternative preserves browser implicit-type semantics.
- Actual licensed AnimatedDropdown drives member/page/thread action groups. CreatorDialog uses licensed AnimatedModal and retains caller busy dismissal guards. Admin command palette keeps its tested ModalSurface/query/focus lifecycle; its existing controls consume shared primitives.
- Actual licensed DataTable drives creator offer performance and payout history. Dedicated narrow-screen cards keep every value, including payout Arrival. Existing server-rendered admin tables use the same BEUI surface treatment in their owned CSS module.
- Actual licensed StackedBarChart drives exact daily gross revenue and the four existing discovery-funnel counts. Revenue date inspection is keyboard/touch accessible; daily breakdown stays available. No fabricated timeline, metric, trend or forecast was added. DigitSwap displays the exact existing admin/creator/balance KPI values.
- Real creator covers, logos, MemberAvatar decorations, sports/book marks, SlipSurge logo and Whop/Discord marks are retained. Discovery card refinement strengthens actual artwork/identity. No new artwork was generated.
- Intentional platform-native input types, now with owned theme/focus styling on all 41 visible fields (8 hidden fields unchanged): {"time":2,"file":15,"color":4,"checkbox":5,"datetime-local":1,"date":13,"hidden":8,"range":1} (49 source instances). File upload, checkbox/radio, color, range, hidden and native calendar/time controls retain platform behavior and existing handlers.

### Source and contract checks

- AST comparison: all 150 original fetch/.from/.rpc call expressions are identical across the changed tracked UI source. No backend/API/migration/job/provider code was edited or run.
- Latest focused existing suite: 81/81 PASS across unified-admin-experience, account-preferences-privacy, creator-storefront, creator-guided-storefront, creator-payment-setup and creator-wallet. Admin key-value SiteInput follow-up: unified-admin-experience 9/9 PASS. These tests use fixtures/local in-memory data, not live operations.
- Full TypeScript with no output/incremental writes: PASS after the chart/table/KPI integration. The malformed intermediate creator analytics JSX was fixed; current TS parser reports no syntax errors.
- Scoped owned lint: PASS with pass-on-unpruned-suppressions and the pre-existing SportMatrixMarketplace load-effect failure excluded. The same react-hooks/set-state-in-effect error was reproduced directly on HEAD (baseline line 35, changed source line 37); its data-fetch lifecycle was deliberately preserved. No assertion was weakened and no test changes remain.

### Browser verification handoff

All visual/interaction cells remain PENDING until root records actual data-filled desktop/intermediate/mobile light/dark evidence. Root is the sole browser operator. Prioritize settings profile/research/notifications; creator directory/storefront/Studio products/setup/analytics; payout chart/history without financial actions; admin users GET filters/action menus and settings persistence/cancel paths. Verify actual focus return, busy close guards, provider marks, keyboard chart/select navigation, reduced motion and narrow-screen overflow. Source tests do not certify rendered appearance or live Whop actions.


### Final source verification

Current full TypeScript PASS; final scoped lint PASS; final focused suite 81/81 PASS; git diff --check PASS; every owned TSX file parses without errors. Extended remote/auth/query operation comparison: 276 expressions unchanged, 0 differing files. API/backend/migration/job sources remain outside this workstream.

### Source hashes for root visual receipts

These hashes identify the handed-off source, not a visual pass. Root captures and interactions must record the source revision they actually show.

| File | SHA-256 |
| --- | --- |
| hub/src/components/creator/CreatorDialog.tsx | d2327f4b1eed5bae761fc7675d02a6e91fc3fac90220a3132e06793a50216962 |
| hub/src/components/admin/AdminActionMenu.tsx | 0538326be7f05d721f63ba00b74ac196f56fbac95ca5b4c9605d46887b391bbb |
| hub/src/components/admin/AdminUserActions.tsx | 3f1c97d90d2c2c23567a0e1280ebe02e4e9f4f2c4fcc3132c936ed32216e7772 |
| hub/src/components/settings/ProfileForm.tsx | fac089c22b37a4b6bb9587ccd028dae6343c8c6f6b8b42f9098cc84a0e259fcb |
| hub/src/components/settings/ResearchPreferencesForm.tsx | 6a422359351d2a8dee0bb6b7db419478e4b3d92f295b71a31e4a4dc9fa2ed667 |
| hub/src/app/creators/CreatorDirectory.tsx | f155abe75db4b218a84487624bbeebe2f474825fa565273725acdbc7ea8ed496 |
| hub/src/app/creators/studio/CreatorFunnelChart.tsx | 596c4d57e05075e41212bd6f0e5fdd7fc23944a80df8fd76d6848c7e1ba179b2 |
| hub/src/app/creators/studio/CreatorAnalyticsDashboard.tsx | 3b5ad3407f0a86a74b8c967dc2d737bb379af483dd053bf5921139105db93ff6 |
| hub/src/app/creators/studio/CreatorPerformanceTable.tsx | 2b6c417a97233592ae91a35f9c3af8cf7bd9ee963f8b14bb236fe6f13a4f37d7 |
| hub/src/app/creators/payouts/CreatorPayoutTable.tsx | 77701c715ba9c0b4e4100e2db925edd957cbfe8a7254e274f91781f71f3d60ee |
| hub/src/app/creators/payouts/PayoutSetupClient.tsx | da4091f4e8cb524465330b0e1a2234a02879994e1c6b7c0167dd0eb1c3b72568 |


## Native-control completion · 12 December 2026

All scoped source decisions are complete. No owned native button or select tags remain. The source retains 149 typed motion buttons and 116 Pressable buttons with unchanged browser semantics, plus 42 SiteSelect and 77 SiteInput instances.

The 22 textareas retain native editing, rows, maxlength, refs, validation and resize intent. Each now uses the named ss-textarea class plus an owned scoped module. Twelve lacked an accessible name; names now match their existing visible labels. All 41 visible platform inputs have named ss-native-field/ss-native-choice/ss-native-file classes. Date/time pickers have explicit light/dark color-scheme. File pickers, color controls, checkboxes and ranges keep their platform behavior and existing dimensions/handlers. Eight hidden inputs are untouched.

The new owned style source is hub/src/components/settings/workspaceFields.module.css. It adds theme-aware surfaces, focus, disabled/placeholder states and phone legibility without changing shared global styles or primitives.

### Completion verification

- Current full TypeScript PASS.
- Current scoped owned lint PASS with the previously documented baseline exception and unused-suppression inventory flag.
- Current focused existing suite 81/81 PASS.
- git diff --check PASS.
- AST comparison of all 71 original native inputs/textareas: zero noncosmetic attribute differences (only style classes and added accessible names excluded).
- Pressable tag pass: 116 controls, 39 files, every original attribute/handler byte-identical, zero type assignments.
- Browser visual/interaction cells remain PENDING root; these source checks are not a rendered certification.

| Additional current source | SHA-256 |
| --- | --- |
| hub/src/components/settings/workspaceFields.module.css | 9f2d4ea54e672133f37630153eb76a7e3181cd6c5749843dc03e80ce49e511dd |


## Final browser findings correction batch

The main agent's settled four-layout audit supplied actual missing field names, Discord compose overflow and small purposeful targets. This follow-up adds visible-text aria-label values to Badge create/edit/card/award-search states; Content Posts query/date/sort fields; Reports query (also the Content Reports redirect destination); Discord compose and configuration fields; import dates; Matrix Backtest fields; Notifications filters; Site Banner text/colors; and Social Platforms create/edit fields. File, color and date controls retain their native types and handlers.

Discord compose now constrains grid/flex children and licensed input wrappers with min-width:0, stacks paired fields below sm, wraps actions and long preview text, and gives its color input a 44px height. Dashboard Details/View all links have 44px hit areas. Product Audit dimension-sort headers use a scoped minimum width of 32px on desktop and 44px on coarse/narrow layouts. Banner colors have 44x44px minima. The payout View analytics link has a 44px coarse/narrow height. Shared primitives, globals, research, APIs, provider permissions and persistence are unchanged.

Final verification: **60/60 focused tests PASS**, full TypeScript PASS, three style modules parse. **913 JSX sites** retain all original attributes except added names/classes; **274 non-JSX functions** and **136 remote/query expressions** are unchanged across 15 compared sources. Scoped lint remains exactly its baseline **38 errors / 0 warnings**, no additions. Rendered correctness awaits the main agent's rebuilt settled browser recheck. This receipt does not claim full visual certification.

Separate read-only findings: All-Star2026 has no review HTTP fixture; its real route's external game-feed fetch is blocked by the review network guard, so the existing 502 and PageState error are expected fixture fallthrough. No MLB endpoint, backend or research behavior was changed. Admin Design System's loading flag comes from its deliberate Loading movement feedback example, alongside empty/error/offline examples; the page is already rendered.

Frozen application paths and hashes:

| File | SHA-256 |
| --- | --- |
| hub/src/app/admin/badges/BadgeManager.tsx | 7764a49f211fefe26086492fbf5c8f8d0e52b928e76d6f570ec4330a113cc377 |
| hub/src/app/admin/content/posts/page.tsx | 04321ace1b955fd785e3d7fc75cc42d2ef60a109fcbad5a373d8ac44342ef37b |
| hub/src/app/admin/reports/page.tsx | 2f3db41592c1ebc4c560a9eb138fbd7b46f644bc929e0741efb0ce3be0238f3e |
| hub/src/app/admin/discord/compose/ComposeEmbedForm.tsx | 5278def706c7340506a54d67f7efcc449c952e7bca93280a59ba77b01aaf5249 |
| hub/src/app/admin/discord/DiscordBotManager.tsx | 362b31b5f7030815b301c381d41d0ebfdf98a9922429cc2fec20b2d3f91e01bc |
| hub/src/app/admin/fanduel-import/FanduelImportForm.tsx | 650a990b19075d10837a17a0bc99ae3af59f73359c22a6db8f34a1ff8b76df4f |
| hub/src/app/admin/mgm-import/MgmImportForm.tsx | 74a08e374350d220e2e70cda05df5d925fb841316719e7381e11974e74982394 |
| hub/src/app/admin/pikkit-import/PikkitImportForm.tsx | 8e5eb8c956e41fb1d3faa5446167be92e20105952299b38530751181155d61fb |
| hub/src/app/admin/matrix-backtest/MatrixBacktestForm.tsx | 5e45ecb729dcd3d9fe0e8eab34344cf9bbdad1c85b6f28a2286dfc0acfd77649 |
| hub/src/app/admin/notifications/page.tsx | f49b699623977dab102615c70800b1dd150c84a75848d8073002a77af256b1a7 |
| hub/src/app/admin/page.tsx | 5eb1eda1052b6af94bedff144acbb1611dd4f787963d77363d0dce08fdcc10d2 |
| hub/src/app/admin/product-audit/ProductAuditClient.tsx | 0e57686174b64c761c74d2e95f26a926facbb028641d64f190b1944f8a328bcd |
| hub/src/app/admin/site-banner/SiteBannerManager.tsx | cec5cb5189da8d886e8f023417f781845dc7416d7508bd2acf599c8857133e3e |
| hub/src/app/admin/social-platforms/SocialPlatformManager.tsx | 14d969a7d6e29b14169b821de098f564f4a9047a9dd35ba626d172032479766a |
| hub/src/app/admin/discord/compose/ComposeEmbedForm.module.css | f4b05619964b719a9814fe984870dc075b9e7b7ce67c42c2441b94b137cc490e |
| hub/src/components/admin/adminAuditControls.module.css | 609d4f8d4d6c7a232002aec1334fcea1817d1824c91d6f7ee9a4b74501f257dc |
| hub/src/components/creator/creatorWallet.module.css | 5215035df0b601a176e69c2303f62a08644e132e7df712ec40706674fc4a12a8 |


## Final local navigation and native-field targets

The main agent reported Dugout Previous day/Next day links at 38px wide, sports/scores league links at 34px high, Spray Charts Date input at 42px high, and the profile Custom input at 34x28px on phones. Source inspection confirms the profile flag is the visible native color picker; both hidden avatar/banner file inputs remain unchanged. Named local modules now define 44px arrow columns, 44px narrow/coarse league-link and Spray-date minimum heights, and 44x44px narrow/coarse color-picker minima (32px on desktop). No shared or global button rule was added. The scores route already redirects to sports, preserving the date query.

Checks: affected Dugout/profile/control suite **40/40 PASS**; full TypeScript PASS; all four CSS modules and local 44px target rules parse. Profile preserves all 91 JSX sites' original behavior attributes and both hidden uploads; lint remains its existing 2 errors with no additions. A broader cross-sport selection passes 5/6: the NBA composer route harness lacks new bestbookResearch/nbaSupplementalProps import stubs. Root received the precise fixture cause; no NBA route or test assertion was changed in this batch. The local target sources are frozen pending root's rebuilt browser verification.

| Frozen file | SHA-256 |
| --- | --- |
| hub/src/app/dugout/dugout-page.module.css | f044a65fe77dc5abc1a4358bd8bff2c3f123f084c3f97c9d004ca432568d1bb9 |
| hub/src/app/sports/scores.module.css | b9ee4998a018eb87786c7b5e5ebac0f6c9f2232a6729409adeb49712211dfa00 |
| hub/src/app/spray-charts/SprayChartsExplorer.module.css | f089659d9f5b42f003412a39404b0365e881fbf86b47038b86eb8b26bbc7ca6e |
| hub/src/components/settings/ProfileForm.tsx | 253764e86420aebf9f6f764c684dac327d1c713c713a67e518e8747023a2df6c |
| hub/src/components/settings/ProfileControls.module.css | 47f248b4003d00d023b2de95dc7a758ed3d8796ff0bd224ac88634c629b42208 |


Final compose color recheck: the shared admin color selector (specificity 0,2,1) overrode the earlier local minimum (0,1,0). The compose module now uses `.layout input.color[type=color]` (0,3,1) with explicit 44px border-box height and 44px minima. CSS parsing, specificity comparison and scoped diff checks PASS. Only that local CSS source changed; TSX, native behavior and shared rules are unchanged. Root owns the rebuilt visible-height verification.


## CreatorDialog open-state stacking correction

A real open-state browser check exposed a modal defect that closed-page grids did not test: CreatorDialog applied the global modal 500 layer again to its internal backdrop, while the licensed viewport was 101 inside the same context. The panel existed but was painted behind the blurred backdrop. The adapter now keeps the outer application modal layer unchanged, uses local backdrop 0, and supplies viewport `z-[1]` so the licensed utility merge removes z101. No shared modal, portal, focus or busy-dismiss code changed.

The new creator-dialog-layering.test.mts renders the actual adapter, licensed modal, Headless UI, compiled Tailwind utilities and compiled CSS module. It asserts same-context backdrop 0/viewport 1, retained outer modal layer, focus within the real dialog, busy close/Escape guards and opener restoration. **16/16 focused modal/control tests PASS**, full TypeScript PASS, scoped ESLint PASS, diff check PASS. JSDOM verifies DOM/CSS contracts and events; it does not certify paint or physical hit testing. Rebuilt browser open-state and nested-select checks remain with root. The separate body-portal/select layer concern was reported to root without altering shared popup behavior.

| Frozen file | SHA-256 |
| --- | --- |
| hub/src/components/creator/CreatorDialog.tsx | f18dd20777e1d5330c55b50141945facd40e0fc9aa423f11fe6a656bd08efaa3 |
| hub/src/components/creator/creatorWorkspace.module.css | 3a1cba301696fb37b4ff5006300bf2c8af94d71284535120b0e26558ca61adc4 |
| hub/scripts/creator-dialog-layering.test.mts | 7846520c5a4bf636b0cb05732639fa162a070c9328e6c0cf9a004da2efa0607c |
