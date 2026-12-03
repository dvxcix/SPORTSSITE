import { nflMatchupTeam } from './nflMatchupBoard'
import type { NflOddsPlayer, SidelineOddsBoard } from '@/lib/nflOddsTypes'
import { normalizeNflPlayerName } from './nflPlayerName'

export type NflPikkitPick = {
  playerName: string
  playerKey: string
  team: string | null
  position: string | null
  picks: number
}

export type NflPikkitMarket = {
  propType: string
  label: string
  rawKey: string
  rawLabel: string
  players: NflPikkitPick[]
}

export type NflPikkitSnapshot = {
  gameId: string
  gameDate: string
  season: number
  week: number
  awayTeam: string
  homeTeam: string
  capturedAt: string
  sourceUrl: string | null
  markets: NflPikkitMarket[]
  /** Retained for admin audit, but excluded from display after a capture fault. */
  invalidMarkets?: string[]
}

export function normalizeNflPikkitName(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
}

export type NflPikkitIdentity = {
  name: string
  team: string | null
  position: string | null
  aliases?: string[]
}

export type ResolvedNflPikkitEntry = {
  identity: NflPikkitIdentity
  marketLabel: string
}

function defaultMarketLabel(category: string) {
  const normalized = category.toLowerCase()
  if (/\b(first|1st|second|2nd)\s+half\b/.test(normalized)) return category
  if (/\b(first|1st)\s+(touchdown|td)\b|\bftd\b/.test(normalized)) return 'First Touchdown Scorer'
  if (/\blast\s+(touchdown|td)\b/.test(normalized)) return 'Last Touchdown Scorer'
  if (/\btotal\s+(touchdowns?|tds?)\b/.test(normalized)) return 'Total TDs'
  if (normalized.includes('touchdown')) return 'Anytime Touchdown Scorer'
  if (normalized.includes('passing')) return 'Passing Yards'
  if (normalized.includes('receiving')) return 'Receiving Yards'
  if (normalized.includes('rushing')) return 'Rushing Yards'
  if (normalized.includes('kicking')) return 'Kicking Points'
  return category
}

/**
 * Pikkit's NFL tabs are broad categories. Each pick row may therefore be
 * rendered as either just the player name (the category's default market) or
 * "Player Name + market". Resolve the longest real player-name prefix first;
 * headings such as "Anytime TD Scorer" intentionally resolve to null.
 */
export function resolveNflPikkitEntry(
  rawName: string,
  category: string,
  identities: NflPikkitIdentity[],
): ResolvedNflPikkitEntry | null {
  // Remove name suffix tokens before splitting the player from the market.
  // Keep the original identity; only normalize matching text.
  const withoutSuffix = (value: string) => value.replace(/\b(?:jr|sr|ii|iii|iv|v)\b\.?/gi, '').replace(/\s+/g, ' ').trim()
  rawName = withoutSuffix(rawName)
  const normalizedRaw = normalizeNflPikkitName(rawName)
  if (!normalizedRaw) return null

  const matches = identities.flatMap(identity => {
    const aliases = [identity.name, ...(identity.aliases ?? [])].map(withoutSuffix)
    return aliases.flatMap(alias => {
      const normalizedAlias = normalizeNflPikkitName(alias)
      return normalizedAlias && normalizedRaw.startsWith(normalizedAlias)
        ? [{ identity, alias, normalizedAlias }]
        : []
    })
  }).sort((left, right) => right.normalizedAlias.length - left.normalizedAlias.length)

  const match = matches[0]
  if (!match) return null

  let suffix = ''
  if (rawName.toLowerCase().startsWith(match.alias.toLowerCase())) {
    suffix = rawName.slice(match.alias.length).trim()
  } else {
    const aliasWords = match.alias.trim().split(/\s+/).length
    suffix = rawName.trim().split(/\s+/).slice(aliasWords).join(' ').trim()
  }

  return { identity: match.identity, marketLabel: suffix || defaultMarketLabel(category) }
}

function slug(value: string) {
  return value.toLowerCase().replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80)
}

export function canonicalizeNflPikkitMarket(rawKey: string, rawLabel = '') {
  // A bare TD total is not an Anytime/First scorer contract.
  if (/^tds$/i.test((rawLabel || rawKey).trim())) return 'tds'
  // The prefix names a broad source tab, not another leg of a combo market.
  const marketKey = rawKey.includes(':') ? rawKey.slice(rawKey.indexOf(':') + 1) : rawKey
  const key = /^(receiving|rushing|passing)$/i.test(marketKey) && rawLabel ? '' : marketKey
  const source = `${key} ${rawLabel}`.toLowerCase().replace(/[_-]+/g, ' ').replace(/\brec\.?\b/g, 'reception').replace(/\byds\b/g, 'yards').replace(/\btds?\b/g, 'touchdown').replace(/\b1st\b/g, 'first').replace(/\s+/g, ' ').trim()
  const has = (...words: string[]) => words.every(word => source.includes(word))

  if ((has('first half') || has('1st half')) && has('touchdown')) return 'anytime_td_1h'
  if ((has('second half') || has('2nd half')) && has('touchdown')) return 'anytime_td_2h'
  if (has('first', 'touchdown') || /\bftd\b/.test(source)) return 'first_td'
  if (has('last', 'touchdown')) return 'last_td'
  if (has('total', 'touchdown')) return 'total_tds'
  if ((has('2+') || has('two plus') || has('2 or more')) && has('touchdown')) return 'two_plus_td'
  if ((has('3+') || has('three plus') || has('3 or more')) && has('touchdown')) return 'three_plus_td'
  if (has('anytime', 'touchdown') || has('touchdown scorer') || source === 'touchdowns' || source === 'touchdown') return 'anytime_td'
  if ((has('rush') || has('rushing')) && (has('receiv') || has('reception')) && has('yard')) return 'rushing_receiving_yards'
  if (has('passing', 'yard')) return 'passing_yards'
  if (has('pass', 'yard')) return 'passing_yards'
  if (has('passing', 'touchdown') || has('pass', 'touchdown') || has('pass', 'td')) return 'passing_tds'
  if (has('passing', 'attempt') || has('pass', 'attempt') || has('pass', 'att')) return 'passing_attempts'
  if (has('passing', 'completion') || has('pass', 'completion') || has('pass', 'comp') || has('completions')) return 'passing_completions'
  if (has('interception')) return 'interceptions'
  if ((has('longest', 'rush') || has('long', 'rush'))) return 'longest_rush'
  if (has('rushing', 'attempt') || has('rush', 'attempt') || has('rush', 'att') || has('carries')) return 'rushing_attempts'
  if (has('rushing', 'yard') || has('rush', 'yard')) return 'rushing_yards'
  if ((has('longest', 'reception') || has('long', 'reception') || has('long', 'receiv') || /\blong\s+rec\b/.test(source))) return 'longest_reception'
  if (has('receiving', 'yard') || has('receiver', 'yard')) return 'receiving_yards'
  if (has('rec', 'yard')) return 'receiving_yards'
  if (has('reception') || has('catches') || source === 'rec' || has('rec', 'total')) return 'receptions'
  if (has('field', 'goal', 'made') || has('fg', 'made')) return 'field_goals_made'
  if (has('kicking', 'point') || has('kicking', 'pts')) return 'kicking_points'
  if (has('extra', 'point') || has('pat', 'made')) return 'extra_points'
  if (has('defensive', 'touchdown') || has('defense', 'touchdown')) return 'defensive_td'
  return slug(rawLabel || rawKey) || 'unknown'
}

const nflPickTeam = (team: string) => normalizeNflPikkitName(nflMatchupTeam(team))

export function attachNflPikkitSnapshot(board: SidelineOddsBoard, snapshot: NflPikkitSnapshot | null): SidelineOddsBoard {
  if (!snapshot) return { ...board, picksCapturedAt: null, players: board.players.map(player => ({ ...player, publicPicks: [] })) }
  const gameTeams = [snapshot.awayTeam, snapshot.homeTeam].map(nflPickTeam)
  const picksByPlayer = new Map<string, NonNullable<NflOddsPlayer['publicPicks']>>()
  const boardNameCounts = new Map<string, number>()
  for (const player of board.players) {
    const name = normalizeNflPlayerName(player.name)
    boardNameCounts.set(name, (boardNameCounts.get(name) ?? 0) + 1)
  }
  for (const market of snapshot.markets) {
    // Normalize again at read time so already-stored captures from an older
    // importer immediately populate the correct Sideline column.
    const propType = canonicalizeNflPikkitMarket(market.propType || market.rawKey, market.rawLabel || market.label)
    if (snapshot.invalidMarkets?.includes(propType)) continue
    for (const player of market.players) {
      const name = normalizeNflPlayerName(player.playerName || player.playerKey)
      const suppliedTeam = nflPickTeam(player.team ?? '')
      const candidates = board.players.filter(candidate => normalizeNflPlayerName(candidate.name) === name
        && Boolean(candidate.gsisId) && gameTeams.includes(nflPickTeam(candidate.team)))
      // Old captures may inherit a same-name player's unrelated team from odds.
      // Repair only against a unique, canonically identified player in this game.
      const repairedTeam = suppliedTeam && !gameTeams.includes(suppliedTeam) && candidates.length === 1
        ? nflPickTeam(candidates[0].team) : suppliedTeam
      const key = `${repairedTeam}:${name}`
      const pick = { propType, label: market.label, rawMarket: market.rawLabel, picks: player.picks, capturedAt: snapshot.capturedAt }
      picksByPlayer.set(key, [...(picksByPlayer.get(key) ?? []), pick])
    }
  }
  return {
    ...board,
    picksCapturedAt: snapshot.capturedAt,
    players: board.players.map(player => {
      const name = normalizeNflPlayerName(player.name)
      const exact = picksByPlayer.get(`${nflPickTeam(player.team)}:${name}`)
      return { ...player, publicPicks: exact ?? (boardNameCounts.get(name) === 1 ? picksByPlayer.get(`:${name}`) : undefined) ?? [] }
    }),
  }
}
