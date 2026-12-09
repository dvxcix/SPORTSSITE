const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function validGameDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}

function parts(at: number) {
  return Object.fromEntries(eastern.formatToParts(new Date(at)).map(part => [part.type, part.value]))
}
export function gameEasternDate(at: number) {
  const p = parts(at)
  return `${p.year}-${p.month}-${p.day}`
}

/** Midnight Eastern is the NBA/NFL date-only placeholder, not a confirmed
 * scheduled start. UTC midnight is a legitimate evening game and stays valid. */
export function gameTimeIsPlaceholder(at: number) {
  if (!Number.isFinite(at)) return true
  const p = parts(at)
  return p.hour === '00' && p.minute === '00' && p.second === '00'
}

/** Require a full timestamp and explicit timezone. Date.parse accepts date-only
 * strings, local times and rolled calendar dates that must never freeze a game. */
export function verifiedGameStart(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)
    || !validGameDate(value.slice(0, 10))) return null
  const at = Date.parse(value)
  return Number.isFinite(at) && !gameTimeIsPlaceholder(at) ? at : null
}

/** Round-trip Eastern schedule clocks, including DST. Unknown, midnight,
 * out-of-range and nonexistent local times are unavailable, never normalized. */
export function easternGameStart(date: string, time: string | null | undefined): Date | null {
  if (!validGameDate(date) || !time || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const normalized = time.padStart(5, '0')
  if (normalized === '00:00') return null
  const [year, month, day] = date.split('-').map(Number), [hour, minute] = time.split(':').map(Number)
  const desired = Date.UTC(year, month - 1, day, hour, minute)
  let at = desired
  for (let pass = 0; pass < 2; pass++) {
    const p = parts(at)
    at += desired - Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second))
  }
  const p = parts(at)
  return `${p.year}-${p.month}-${p.day}` === date && `${p.hour}:${p.minute}` === normalized ? new Date(at) : null
}
