import { normalizeVendor } from './sportsbookSlip'

export const nativeSlipBooks = { fanduel: 'FanDuel', draftkings: 'DraftKings' } as const
type Book = keyof typeof nativeSlipBooks
type Sport = 'NBA' | 'NFL'
type Side = 'milestone' | 'over' | 'under'

export type SlipSelection = {
  book: Book
  sport: Sport
  game_pk: string
  game_date: string
  player_id: string
  prop_key: string
  numeric_line: number
  market_side: Side
}

type Game = {
  gamePk: string
  gameDate: string
  awayTeam: string
  homeTeam: string
  awayAbbr: string
  homeAbbr: string
  players: {
    player_id: string
    name: string
    markets: { prop_type: string; label: string; line: number | null; offers: { vendor: string; side: string }[] }[]
  }[]
}

type VerifiedSelection = SlipSelection & {
  player: string
  market: string
  away: string
  home: string
  awayAbbr: string
  homeAbbr: string
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function key(value: unknown) {
  return typeof value === 'string' ? normalizeVendor(value) : ''
}

export function parseSlipSelections(input: unknown): SlipSelection[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) return null
  const selections: SlipSelection[] = []
  const identities = new Set<string>()
  for (const item of input) {
    const { sport, game_pk, game_date, player_id, prop_key, numeric_line, market_side, book } = object(item)
    const vendor = key(book)
    if (!Object.hasOwn(nativeSlipBooks, vendor) || (sport !== 'NBA' && sport !== 'NFL')
      || typeof game_pk !== 'string' || !/^[\w:-]{1,80}$/.test(game_pk)
      || typeof game_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(game_date)
      || !Number.isFinite(Date.parse(game_date)) || new Date(game_date).toISOString().slice(0, 10) !== game_date
      || typeof player_id !== 'string' || !/^[\w:-]{1,80}$/.test(player_id)
      || typeof prop_key !== 'string' || !/^[a-z0-9_]{1,80}$/.test(prop_key)
      || typeof numeric_line !== 'number' || !Number.isFinite(numeric_line) || numeric_line < 0 || numeric_line > 2000
      || (market_side !== 'milestone' && market_side !== 'over' && market_side !== 'under')
      || (selections.length > 0 && vendor !== selections[0].book)) return null
    const identity = JSON.stringify([sport, game_pk, game_date, player_id, prop_key, numeric_line, market_side])
    if (identities.has(identity)) return null
    identities.add(identity)
    selections.push({
      book: vendor as Book, sport, game_pk, game_date, player_id, prop_key, numeric_line, market_side,
    })
  }
  return selections
}

export function verifySlipSelection(selection: SlipSelection, games: Game[]): VerifiedSelection | null {
  const game = games.find(game => game.gamePk === selection.game_pk && game.gameDate === selection.game_date)
  const player = game?.players.find(player => player.player_id === selection.player_id)
  const market = player?.markets.find(market => market.prop_type === selection.prop_key &&
    market.line === selection.numeric_line && market.offers.some(offer =>
      key(offer.vendor) === selection.book && offer.side === selection.market_side))
  if (!game || !player || !market) return null
  return { ...selection, player: player.name, market: market.label, away: game.awayTeam, home: game.homeTeam,
    awayAbbr: game.awayAbbr, homeAbbr: game.homeAbbr }
}

function selectionText(leg: VerifiedSelection) {
  const binary = isBinary(leg)
  const selection = binary ? (leg.market_side === 'under' ? 'No' : 'Yes') : leg.market_side === 'milestone' ? `${leg.numeric_line}+` : `${leg.market_side} ${leg.numeric_line}`
  return `${leg.sport}, ${leg.away} at ${leg.home}, ${leg.game_date}: ${leg.player} ${selection} ${leg.market}`
}

function words(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim() : ''
}

function dateInEasternTime(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return null
  if (value.length === 10) return value
  if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null
  const time = new Date(value)
  return Number.isFinite(time.getTime())
    ? time.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : null
}

const periods = [
  { name: 'first half', aliases: /\b(?:1h|1st half|first half|half 1)\b/ },
  { name: 'second half', aliases: /\b(?:2h|2nd half|second half|half 2)\b/ },
  { name: 'first quarter', aliases: /\b(?:q1|1q|1st quarter|first quarter|quarter 1)\b/ },
  { name: 'second quarter', aliases: /\b(?:q2|2q|2nd quarter|second quarter|quarter 2)\b/ },
  { name: 'third quarter', aliases: /\b(?:q3|3q|3rd quarter|third quarter|quarter 3)\b/ },
  { name: 'fourth quarter', aliases: /\b(?:q4|4q|4th quarter|fourth quarter|quarter 4)\b/ },
]
const marketAliases = [
  ['pts', 'points', 'player points'],
  ['reb', 'rebounds', 'player rebounds', 'total rebounds'],
  ['ast', 'assists', 'player assists'],
  ['3pm', 'threes', '3 pointers', '3 pointers made', 'three pointers', 'three pointers made', 'three point field goals made', 'three point makes'],
  ['blk', 'blocks', 'player blocks'], ['stl', 'steals', 'player steals'],
  ['pts reb ast', 'points rebounds assists', 'pra'],
  ['pts reb', 'points rebounds'], ['pts ast', 'points assists'], ['reb ast', 'rebounds assists'],
  ['pass yards', 'passing yards', 'player passing yards'], ['rush yards', 'rushing yards', 'player rushing yards'],
  ['rec yards', 'receiving yards', 'player receiving yards'], ['receptions', 'player receptions'],
  ['pass tds', 'passing touchdowns', 'passing tds'], ['rush attempts', 'rushing attempts'],
  ['anytime td', 'anytime touchdown', 'any time touchdown scorer', 'anytime touchdown scorer'],
  ['first td', 'first touchdown', 'first touchdown scorer', '1st touchdown scorer'],
  ['first basket', 'first basket scorer', 'first field goal scorer'],
  ['double double', 'to record a double double'], ['triple double', 'to record a triple double'],
]

function marketName(value: unknown) {
  let name = words(value)
  for (const { aliases } of periods) name = name.replace(aliases, '').trim()
  return marketAliases.find(names => names.includes(name))?.[0] ?? name
}

function isBinary(leg: VerifiedSelection) {
  return leg.numeric_line === 0.5 && ['anytime td', 'first td', 'first basket', 'double double', 'triple double']
    .includes(marketName(leg.market))
}

function matchesLeg(value: unknown, requested: VerifiedSelection): boolean {
  const bet = object(value)
  const metadata = object(bet.metadata)
  const title = words(requested.market)
  const marketPeriod = periods.find(period => period.aliases.test(title))
  const providerPeriod = words(bet.periodType)
  const validPeriod = marketPeriod ? marketPeriod.aliases.test(providerPeriod)
    : ['game', 'full game', 'fullgame', 'regulation and overtime'].includes(providerPeriod)
  const returnedPeriod = periods.find(period => period.aliases.test(words(bet.betType)))
  const matchup = ` ${words(bet.event)} `
  const hasTeam = (name: string, code: string) => [words(name), words(code)]
    .some(variant => variant !== '' && matchup.includes(` ${variant} `))
  if (!validPeriod || (returnedPeriod && returnedPeriod !== marketPeriod)
    || words(bet.player) !== words(requested.player) || marketName(bet.betType) !== marketName(requested.market)
    || words(metadata.league) !== requested.sport.toLowerCase()
    || dateInEasternTime(metadata.timestamp) !== requested.game_date
    || !hasTeam(requested.away, requested.awayAbbr) || !hasTeam(requested.home, requested.homeAbbr)) return false

  const odds = object(bet.odds)
  const points = typeof odds.points === 'string' ? odds.points.trim() : ''
  const type = words(odds.type)
  if (isBinary(requested)) {
    if (points === '' || points === '0.5') {
      return type === (requested.market_side === 'under' ? 'no' : 'yes')
    }
    return false
  }
  if (!/^\d+(?:\.\d+)?\+?$/.test(points) || Number(points.replace(/\+$/, '')) !== requested.numeric_line) return false
  if (requested.market_side === 'milestone') {
    return ['milestone', 'yes', 'at least'].includes(type) || (points.endsWith('+') && type === 'over')
  }
  return !points.endsWith('+') && type === requested.market_side
}

function verifiedURL(value: unknown, book: Book): string | null {
  if (typeof value !== 'string' || value.length > 4096) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
    const root = book === 'fanduel' ? 'sportsbook.fanduel.com' : 'sportsbook.draftkings.com'
    const isBook = (url.hostname === root || url.hostname.endsWith(`.${root}`))
      && (url.pathname !== '/' || url.search.length > 1)
    const isGambly = ['gambly.com', 'www.gambly.com'].includes(url.hostname) && url.pathname.startsWith('/deeplink/')
    return isBook || isGambly ? url.href : null
  } catch {
    return null
  }
}

export function completeSlipLink(response: unknown, selections: VerifiedSelection[]) {
  const result = object(response)
  if (!selections.length || words(result.status) !== 'complete' || !Array.isArray(result.betSlips)) return null
  const book = selections[0].book
  for (const value of result.betSlips) {
    const slip = object(value)
    if (key(slip.book) !== book || slip.legsRequested !== selections.length || slip.legsMatched !== selections.length
      || !Array.isArray(slip.betslipBets) || slip.betslipBets.length !== selections.length) continue
    const matchIndexes = (slip.betslipBets as unknown[]).map(bet =>
      selections.map((leg, index) => matchesLeg(bet, leg) ? index : -1).filter(index => index >= 0))
    if (matchIndexes.some(indexes => indexes.length !== 1) || new Set(matchIndexes.flat()).size !== selections.length) continue
    const url = verifiedURL(slip.deepLink, book)
    if (url) return url
  }
  return null
}

export async function generateSportsbookSlip(apiKey: string, selections: VerifiedSelection[], signal: AbortSignal) {
  const deadline = AbortSignal.any([AbortSignal.timeout(22_000), signal])
  const headers = { 'X-Api-Key': apiKey, 'Content-Type': 'application/json' }
  async function request(path: string, options?: RequestInit) {
    const response = await fetch(`https://data.unabated.com${path}`, {
      ...options, signal: deadline, headers, redirect: 'error', cache: 'no-store',
    })
    if (!response.ok) throw new Error('Sportsbook link provider unavailable')
    return object(await response.json())
  }

  const submitted = await request('/api/v1/bet/generate', {
    method: 'POST',
    body: JSON.stringify({
      type: 'text', generateMobileLinks: true,
      content: { text: [`${nativeSlipBooks[selections[0].book]} only. Exact selections:`, ...selections.map(selectionText)].join('\n') },
    }),
  })
  const id = submitted.requestId
  if (words(submitted.status) !== 'pending' || typeof id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null
  for (let poll = 0; poll < 9; poll++) {
    await new Promise(resolve => setTimeout(resolve, 2000))
    deadline.throwIfAborted()
    const result = await request(`/api/v1/bet/status/${id}`)
    if (words(result.status) !== 'processing') return completeSlipLink(result, selections)
  }
  return null
}
