import type { VoltSource } from './types'

export const VOLT_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] as const
export type VoltModel = typeof VOLT_MODELS[number]
export type ProviderUsage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number } }
const tokens = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0
/** Usage fields are cumulative within one provider message. Cache writes and
 * reads are separate billable inputs, not included in input_tokens. */
export function priceVoltUsage(model: VoltModel, usage: ProviderUsage) {
  const fresh = tokens(usage.input_tokens), read = tokens(usage.cache_read_input_tokens), created = tokens(usage.cache_creation_input_tokens)
  const five = tokens(usage.cache_creation?.ephemeral_5m_input_tokens), hour = tokens(usage.cache_creation?.ephemeral_1h_input_tokens)
  // Unknown write TTL is charged at the more expensive one-hour rate.
  const unknown = Math.max(0, created - five - hour), output = tokens(usage.output_tokens)
  const input = fresh + read + Math.max(created, five + hour)
  const rates = model === 'claude-opus-5-5' ? [4, 20, .2, 5, 8] : model === 'claude-sonnet-5-5' ? [2, 10, .1, 2.5, 4] : input > 100000 ? [.5, 2.5, .05, .625, 1] : [.1, .5, .01, .125, .2]
  const usd = (fresh * rates[0] + output * rates[1] + read * rates[2] + five * rates[3] + (hour + unknown) * rates[4]) / 1e6
  return { input, output, fresh, read, write5m: five, write1h: hour + unknown, usd: Math.round(usd * 1e6) / 1e6 }
}

/** Preserve every numeric field and cutoff while removing presentation-only
 * images, logos and redundant prose from model input. The original source card
 * is never changed. Owner chat/memory is never a shared public cache entry. */
export function compactVoltFacts(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compactVoltFacts)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).filter(([key]) => !['image', 'logo', 'teamLogo', 'headshot', 'retrievedAt'].includes(key)).map(([key, item]) => [key, compactVoltFacts(item)]))
}

export type HistoryTurn = { prompt: string; answer: string; sources?: VoltSource[]; references?: { players: string[]; scopes: string[] } }
export function voltReferences(sources: VoltSource[]) {
  return { players: [...new Set(sources.flatMap(s => s.artifact?.kind === 'players' ? s.artifact.players.map(p => `${p.name} (${p.team})`) : []))].slice(0, 64), scopes: [...new Set(sources.map(s => s.href))].slice(0, 12) }
}
export function voltHistory(history: HistoryTurn[]) {
  const older = history.slice(0, -12), recent = history.slice(-12)
  const players = new Set<string>(), scopes = new Set<string>()
  for (const turn of older) {
    const refs = turn.references ?? voltReferences(turn.sources ?? [])
    refs.players.forEach(p => players.add(p)); refs.scopes.forEach(s => scopes.add(s))
  }
  const references = { historicalOnly: true, discussedPlayers: [...players].slice(0, 64), scopes: [...scopes].slice(-12), earlierQuestions: older.map(t => t.prompt.slice(0, 300)).slice(-40) }
  let room = 24000
  const messages = recent.slice().reverse().map(t => {
    const savedAnswer = t.answer || (t.references?.scopes.length ? `Displayed saved cards (historical only): ${JSON.stringify(t.references)}` : '')
    const answer = savedAnswer.slice(0, Math.min(2800, Math.max(0, room - 1500))), prompt = t.prompt.slice(0, Math.min(1500, Math.max(0, room - answer.length)))
    room -= prompt.length + answer.length
    return { prompt, answer }
  }).filter(t => t.prompt && t.answer).reverse()
  while (JSON.stringify(references).length > 14000 && references.earlierQuestions.length) references.earlierQuestions.shift()
  return { messages, references: JSON.stringify(references) }
}

export function chooseVoltModel(prompt: string): VoltModel {
  // Unknown, broad and comparative research retains Opus. A cheaper model may
  // explain definitions; it does not calculate the research measures.
  return /^(?:please\s+)?(?:explain|what (?:is|are|does)|how (?:is|are|does|do))\b/i.test(prompt) && /\b(team share|category share|moneyline|odds movement)\b/i.test(prompt)
    && !/\b(player|game|hidden|cross|rank|compare|lost|gained|today|tonight|all|every)\b/i.test(prompt) ? 'claude-sonnet-5-5' : 'claude-opus-5-5'
}
