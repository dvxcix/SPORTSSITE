# VOLT efficiency work in progress

Branch codex/volt-efficient-research, based on main 038e7ed5b. Original dirty checkout preserved. Production remains the previous private pilot pending real evaluation.

Owner approved usage-ledger migration applied once as 20261211121713_volt_efficiency_accounting. Source: hub/supabase/migrations/20261211121322_volt_efficiency_accounting.sql. Do not replay. Postflight RLS/grants and reservation RPC unchanged; paid credits OFF and admin/MFA-only access retained.

Implemented database-first real card routing and native page-specific share shortcuts; unknown scopes fall through rather than guess. Existing phase-safe shared source readers remain canonical, no jobs or duplicate collectors. Prompt caching: shared one-hour static prefix, private five-minute history, automatic request breakpoint. Full read/write/fresh/output accounting per model/turn; unknown usage retains reservation. Research stays Opus, definition explanations use Sonnet; Haiku evaluation only.

Twelve-turn/24K context retained, plus older historical references and owner-only recall. No shared private answer cache. Preview-only evaluation API/UI is restricted to this exact branch and admin/MFA. It uses sequential existing reservations and fixed public historical scenarios.

67 focused checks passed; latest subset passed. Real provider measurements and browser checks are pending. Full TypeScript/lint were running at checkpoint. Open Preview VOLT Usage and run cost/quality comparison; export visible report, inspect failures/cache counters. Then verify native cards, quick shares, save/reload and desktop/mobile Light/Dark. Finish measured credit pricing and the production release record.
