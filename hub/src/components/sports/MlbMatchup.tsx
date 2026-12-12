import { getTeamLogoUrl } from '@slipsurge/core/mlbTeamColors'
import { SafeImage } from '@/components/ui/SafeImage'

/** One compact identity for saved MLB matchups, including partial archives. */
export function MlbMatchup({ away, home }: { away: string | null; home: string | null }) {
  return <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold">
    <SafeImage src={getTeamLogoUrl(away)} alt="" className="size-5 object-contain" />
    {away || 'Away'} <span className="font-normal text-[var(--text-3)]">@</span>
    <SafeImage src={getTeamLogoUrl(home)} alt="" className="size-5 object-contain" />
    {home || 'Home'}
  </span>
}
