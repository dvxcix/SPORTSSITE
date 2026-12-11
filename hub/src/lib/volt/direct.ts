import type { VoltContext, VoltSource } from './types'
import { SPORTSBOOKS } from '@/lib/sportsbooks'

export type VoltQuickAction = 'game_markets' | 'team_loss' | 'category_gain'
type Execute = (name: string, value: unknown) => Promise<{ data: unknown; source?: VoltSource }>
const markets = ['points', 'rebounds', 'assists', 'threes', 'anytime_td', 'first_td', 'receiving_yards', 'receptions', 'rushing_yards', 'passing_yards', 'rushing_receiving_yards', 'double_double', 'triple_double', 'first_score', 'first_field_goal', 'first_basket_including_ft']
const monthNames = ['january','february','march','april','may','june','july','august','september','october','november','december']
export function directCardIntent(prompt: string) {
  if (prompt.length > 240 || /\b(compare|why|rank|hidden|cross|player|touchdown|td|yards|points|rebound|assist|reception|best|recommend|live|score|final|result|every|all games|all teams|not|instead|except|don't)\b/i.test(prompt)) return null
  if (!/^(?:please\s+)?(?:show|where|what|give|pull up)\b/i.test(prompt)) return null
  const found = ['moneyline', 'spread', 'total'].filter(k => new RegExp(`\\b${k}\\b`, 'i').test(prompt))
  const market = found.length === 1 ? found[0] : found.length === 0 && /\b(?:where.*money|bets|splits)\b/i.test(prompt) ? 'moneyline' : null
  if (!market) return null
  const books = SPORTSBOOKS.filter(b => new RegExp(`\\b${b.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(prompt) || new RegExp(`\\b${b.key}\\b`, 'i').test(prompt))
  return books.length > 1 ? null : { market, ...(books[0] ? { book: books[0].key } : {}) }
}
function exactDay(prompt: string, fallback?: string) {
  const iso = prompt.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  if (iso) return iso[1]
  const english = prompt.match(new RegExp(`\\b(${monthNames.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s+(20\\d{2})\\b`, 'i'))
  if (english) return `${english[3]}-${String(monthNames.indexOf(english[1].toLowerCase()) + 1).padStart(2, '0')}-${english[2].padStart(2, '0')}`
  if (/\b(today|tonight)\b/i.test(prompt)) return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  // An unparsed date must never silently use the board's date.
  if (/\b(tomorrow|yesterday|last|next|previous|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d{1,2}[/]\d{1,2}/i.test(prompt) || monthNames.some(m => new RegExp(`\\b${m}\\b`, 'i').test(prompt))) return undefined
  return fallback
}

/** Read the SAME phase-safe database tools as the agent, without a model call.
 * Ambiguous requests fall through to research instead of guessing a matchup. */
export async function tryVoltDirect(options: { prompt: string; context?: VoltContext; action?: VoltQuickAction; execute: Execute; signal: AbortSignal; onRead: () => void }) {
  const { prompt, context, action } = options
  const intent = action === 'game_markets' ? { market: 'moneyline' } : action ? null : directCardIntent(prompt)
  if (!action && !intent) return null
  if (action && !['game_markets', 'team_loss', 'category_gain'].includes(action)) return null
  if (/\bnfl\b/i.test(prompt) && /\bnba\b/i.test(prompt)) return null
  const league = /\bnfl\b/i.test(prompt) ? 'nfl' : /\bnba\b/i.test(prompt) ? 'nba' : context?.sport
  const day = exactDay(prompt, context?.date)
  if (!league || !day) return null
  const read = async (name: string, input: unknown) => { options.signal.throwIfAborted(); options.onRead(); const r = await options.execute(name, input); options.signal.throwIfAborted(); return r }
  const slate = await read('get_slate', { sport: league, date: day })
  const data = slate.data as { exact?: boolean; games?: { id: string; away: string; home: string }[] }
  if (!data.exact || !Array.isArray(data.games)) return null
  const words = new Set(prompt.toUpperCase().match(/\b[A-Z]{2,3}\b/g) ?? [])
  const explicit = data.games.filter(g => words.has(g.away) && words.has(g.home))
  // Explicit mismatched teams must never be replaced with current-page scope.
  const matchupMentioned = /\b[A-Z]{2,3}\s*(?:@|at|vs\.?|versus)\s*[A-Z]{2,3}\b/i.test(prompt)
  if (!action && !explicit.length) {
    let residual = prompt
    for (const book of SPORTSBOOKS) residual = residual.replace(new RegExp(book.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '').replace(new RegExp(`\\b${book.key}\\b`, 'gi'), '')
    const allowed = new Set(['please','show','me','give','pull','up','where','is','s','what','the','money','at','on','in','for','this','game','card','moneyline','spread','total','bets','splits','using','from','nba','nfl','today','tonight',...monthNames])
    if ((residual.toLowerCase().match(/[a-z]+/g) ?? []).some(word => !allowed.has(word))) return null
  }
  const game = explicit.length === 1 ? explicit[0] : !matchupMentioned && context?.sport === league && context?.date === day ? data.games.find(g => g.id === context.game) : undefined
  if (!game) return null
  if (action && action !== 'game_markets') {
    if (!context?.market || !markets.includes(context.market)) return null
    return read('research_game', { sport: league, date: day, gameId: game.id, market: context.market, ...(action === 'team_loss' ? { team: 'loss', sort: 'team_loss' } : { category: 'gain', sort: 'category_gain' }) })
  }
  // Unknown bookmaker wording is left to the agent; don't present another book.
  if (/\b(?:using|on|at|from)\s+[a-z0-9]+\s*(?:sportsbook|sports|book)\b/i.test(prompt) && !intent?.book) return null
  return read('game_markets', { sport: league, date: day, gameId: game.id, market: intent?.market ?? 'moneyline', ...('book' in (intent ?? {}) ? { book: (intent as { book: string }).book } : {}) })
}
