export type PipelineDefinition = {
  name: string
  label: string
  schedule: string
  staleAfterMinutes: number
  area: 'Odds' | 'MLB data' | 'NFL data' | 'NBA data' | 'Alerts' | 'Billing' | 'Picks' | 'Maintenance'
}

const everyMinute = 4
const everyTwoMinutes = 7
const everyFiveMinutes = 12
const everyFifteenMinutes = 35
const daily = 1_560

export const TRACKED_PIPELINES: PipelineDefinition[] = [
  { name: 'bestbook-stream', label: 'BestBook shared odds stream', schedule: 'Continuous cloud worker; cron recovery', staleAfterMinutes: 15, area: 'Odds' },
  { name: 'bdl-odds', label: 'Live odds capture', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Odds' },
  { name: 'nfl-bdl-odds', label: 'NFL live odds capture', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Odds' },
  { name: 'poll-pikkit-nba-picks', label: 'NBA public pick capture', schedule: 'Checks every 30 minutes; captures at 24h, 12h, 4h and 1h before tip when due', staleAfterMinutes: 75, area: 'Picks' },
  { name: 'public-pick-coverage', label: 'NBA/NFL public capture coverage', schedule: 'Every 5 minutes; verifies all upcoming games and retries missing checkpoints', staleAfterMinutes: everyFiveMinutes, area: 'Picks' },
  { name: 'nba-market-capture', label: 'NBA markets, injuries and lineups', schedule: 'Every minute; shared source refreshes', staleAfterMinutes: 5, area: 'Odds' },
  { name: 'nba-book-first-capture', label: 'NBA First Basket book capture', schedule: 'Checks every 30 minutes; captures at 24h, 12h, 4h and 1h before tip when due', staleAfterMinutes: 75, area: 'Odds' },
  { name: 'dispatch-scrapes', label: 'Lineup scrape dispatcher', schedule: 'Every 2 minutes', staleAfterMinutes: everyTwoMinutes, area: 'Odds' },
  { name: 'scrape-fanduel', label: 'FanDuel gap markets', schedule: 'Scheduled and lineup-triggered', staleAfterMinutes: 600, area: 'Odds' },
  { name: 'poll-pikkit-picks', label: 'MLB pick import', schedule: 'T-10h, T-4h, then confirmed-lineup final capture', staleAfterMinutes: 12 * 60, area: 'Picks' },
    { name: 'poll-pikkit-nfl-picks', label: 'NFL Pikkit pick import', schedule: 'Hourly per game in the final 24h; checks every 5 minutes to drain the slate', staleAfterMinutes: 75, area: 'Picks' },
  { name: 'poll-fanduel-nfl', label: 'NFL FanDuel market import', schedule: 'Every 20 minutes with game-window freshness', staleAfterMinutes: 50, area: 'Odds' },
  { name: 'grade-live-picks', label: 'Live pick grading', schedule: 'Every 2 minutes', staleAfterMinutes: everyTwoMinutes, area: 'Picks' },
  { name: 'settle-picks', label: 'Daily pick settlement', schedule: 'Daily', staleAfterMinutes: daily, area: 'Picks' },
  { name: 'lineup-confirmed', label: 'Confirmed lineups', schedule: 'Every 5 minutes', staleAfterMinutes: everyFiveMinutes, area: 'MLB data' },
  { name: 'hr-alerts', label: 'Home run alerts', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Alerts' },
  { name: 'near-hr-alerts', label: 'Near home run alerts', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Alerts' },
  ...(process.env.SLIPSURGE_NATIVE_GAME_ALERTS === '1'
    ? [{ name: 'native-game-alerts', label: 'iOS live game alerts', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Alerts' as const }]
    : []),
  { name: 'native-player-news', label: 'iOS injury and roster alerts', schedule: 'Every 5 minutes', staleAfterMinutes: everyFiveMinutes, area: 'Alerts' },
  { name: 'slate-drop', label: 'Daily slate alert', schedule: 'Daily', staleAfterMinutes: daily, area: 'Alerts' },
  { name: 'mlb-sync-bio', label: 'MLB player biographies', schedule: 'Every 15 minutes', staleAfterMinutes: everyFifteenMinutes, area: 'MLB data' },
  { name: 'mlb-sync-season-stats', label: 'MLB season statistics', schedule: 'Every 15 minutes', staleAfterMinutes: everyFifteenMinutes, area: 'MLB data' },
  { name: 'mlb-sync-career-stats', label: 'MLB career statistics', schedule: 'Every 15 minutes', staleAfterMinutes: everyFifteenMinutes, area: 'MLB data' },
  { name: 'savant-sync-tier-a', label: 'Savant core metrics', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-bat-tracking', label: 'Savant bat tracking', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-batted-ball', label: 'Savant batted-ball metrics', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-swing-take', label: 'Savant swing and take', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-swing-timing', label: 'Savant swing timing', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-batting-stance', label: 'Savant batting stance', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-swing-path', label: 'Savant swing path', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-hr-details', label: 'Savant home run detail', schedule: 'Hourly morning retry', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-pitch-arsenal-stats', label: 'Pitch arsenal statistics', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-pitch-arsenal-details', label: 'Pitch arsenal detail', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-pitch-log', label: 'Pitch logs', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'pitch-log-freshness-check', label: 'Pitch-log freshness check', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'statcast-integrity-check', label: 'Full-season Statcast integrity', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'savant-sync-affinity', label: 'Pitch affinity metrics', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'dugout-statcast-precompute', label: 'Dugout Statcast cache', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'dugout-matchup-edge-precompute', label: 'Dugout matchup cache', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'dugout-pitchlog-stat-precompute', label: 'Dugout pitch-log cache', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'dugout-season-avg-precompute', label: 'Dugout season-average cache', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'research-mechanics-precompute', label: 'HR mechanics window cache', schedule: 'Hourly morning gate and lineup-triggered', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'market-dna-maintenance', label: 'Market DNA maintenance', schedule: 'Daily', staleAfterMinutes: daily, area: 'MLB data' },
  { name: 'nfl-sync-teams', label: 'NFL teams', schedule: 'Daily', staleAfterMinutes: daily, area: 'NFL data' },
  { name: 'nfl-sync-players', label: 'NFL players', schedule: 'Daily', staleAfterMinutes: daily, area: 'NFL data' },
  { name: 'nfl-sync-schedule', label: 'NFL schedule', schedule: 'Hourly', staleAfterMinutes: 130, area: 'NFL data' },
  { name: 'nfl-sync-player-stats', label: 'NFL player statistics', schedule: 'Hourly', staleAfterMinutes: 130, area: 'NFL data' },
  { name: 'nfl-sync-ngs', label: 'NFL Next Gen Stats', schedule: 'Every 3 hours', staleAfterMinutes: 210, area: 'NFL data' },
  { name: 'nfl-sync-pbp', label: 'NFL play-by-play', schedule: 'Hourly', staleAfterMinutes: 130, area: 'NFL data' },
  { name: 'nfl-sync-game-events', label: 'NFL game events', schedule: 'Every 2 minutes', staleAfterMinutes: everyTwoMinutes, area: 'NFL data' },
  { name: 'nfl-sync-advanced', label: 'NFL advanced statistics', schedule: 'Every 3 hours', staleAfterMinutes: 210, area: 'NFL data' },
  { name: 'nfl-compute-dvp', label: 'NFL defense vs position', schedule: 'Twice daily', staleAfterMinutes: daily, area: 'NFL data' },
  { name: 'whop-reconcile', label: 'Whop plan reconciliation', schedule: 'Every 15 minutes', staleAfterMinutes: everyFifteenMinutes, area: 'Billing' },
  { name: 'creator-discord', label: 'Creator Discord membership access', schedule: 'Every minute; active roles rechecked every 5 minutes', staleAfterMinutes: everyMinute, area: 'Billing' },
  { name: 'whop-addon-reconcile', label: 'Whop add-on reconciliation', schedule: 'Every 15 minutes', staleAfterMinutes: everyFifteenMinutes, area: 'Billing' },
  { name: 'replay-operational-retries', label: 'External delivery replay', schedule: 'Every 5 minutes', staleAfterMinutes: everyFiveMinutes, area: 'Maintenance' },
  { name: 'process-contact-recap-exports', label: 'Contact recap exports', schedule: 'Every minute', staleAfterMinutes: 5, area: 'Maintenance' },
  { name: 'process-contact-alerts', label: 'Instant contact alerts', schedule: 'Every minute + feed wake-up', staleAfterMinutes: 5, area: 'Maintenance' },
  { name: 'publish-scheduled-posts', label: 'Creator scheduled publishing', schedule: 'Every minute', staleAfterMinutes: everyMinute, area: 'Maintenance' },
  { name: 'prune-notifications', label: 'Notification and telemetry retention', schedule: 'Daily', staleAfterMinutes: daily, area: 'Maintenance' },
  { name: 'archive-stale-watchlist', label: 'Watchlist archive', schedule: 'Daily', staleAfterMinutes: daily, area: 'Maintenance' },
  { name: 'nba-research-sync', label: 'NBA historical research ingestion', schedule: 'Every minute, resumable batches', staleAfterMinutes: 10, area: 'NBA data' },
  { name: 'nba-model-validate', label: 'NBA temporal model validation', schedule: 'Every 5 minutes until reference seasons are validated', staleAfterMinutes: 20, area: 'NBA data' },
  { name: 'nba-research-snapshot', label: 'NBA pregame score ledger and research grading', schedule: 'Every 5 minutes', staleAfterMinutes: 20, area: 'NBA data' },
]
