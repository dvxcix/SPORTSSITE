import { sportLogoUrl } from '@/lib/sportLogos'
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import { SPORTSBOOKS, canonicalSportsbook } from '@/lib/sportsbooks'

export type SelectBranding = 'book' | 'sport' | 'nba' | 'nfl' | 'mlb'
export type OptionArtwork = { logo?: string; team?: string; opponent?: string; league?: string }

const bookMarks = new Map<string, string>()
for (const book of SPORTSBOOKS) {
  bookMarks.set(book.key, book.logo)
  bookMarks.set(canonicalSportsbook(book.label), book.logo)
}

/** The option value can be a database ID. Resolve artwork independently of the submitted value. */
export function selectArtwork(branding: SelectBranding | undefined, option: OptionArtwork & { value: string; textValue?: string }) {
  const { logo, value, textValue, team, opponent } = option
  if (logo) return [logo]
  if (!branding) return []
  if (branding === 'book') {
    const src = bookMarks.get(canonicalSportsbook(value)) ?? (textValue && bookMarks.get(canonicalSportsbook(textValue)))
    return src ? [src] : []
  }
  if (branding === 'sport') {
    const src = sportLogoUrl(value) ?? sportLogoUrl(textValue)
    return src ? [src] : []
  }
  const league = option.league || branding
  if (!team && !opponent && /^(?:all|any|none|\*|)$/i.test(value)) return []
  const teams = opponent ? [team, opponent] : [team || value]
  return teams.flatMap(code => {
    const src = sportTeamLogoUrl(league, code) ?? (team || opponent ? sportLogoUrl(league) : undefined)
    return src ? [src] : []
  })
}
