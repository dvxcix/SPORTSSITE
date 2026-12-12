import { SafeImage } from '@/components/ui/SafeImage'
import { sportLogoUrl } from '@/lib/sportLogos'

const bookMarks = ['fanduel.ico', 'draftkings.png', 'betmgm.png'] as const

/** Shared menu illustration. No sample prices, synthetic movement or extra data reads. */
export function BoardArt({ sport, odds }: { sport: 'nba' | 'nfl'; odds: boolean }) {
  if (odds) return (
    <span aria-hidden="true" className="ss-board-art ss-book-art">
      {bookMarks.map(book => <SafeImage key={book} alt="" src={'/sportsbooks/' + book} width={23} height={23} />)}
    </span>
  )
  return (
    <span aria-hidden="true" className="ss-board-art">
      {sport === 'nba' ? (
        <svg viewBox="0 0 120 118" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M7 1h106v116H7zM7 100h106M7 19h8a46 46 0 0 0 90 0h8M47 100a13 13 0 0 0 26 0H47Z" />
          <path d="M43 1h34v40H43z" fill="#ffffff1a"/>
          <circle cx="60" cy="41" r="13"/><path d="M54 10h12m-15 2a9 9 0 0 0 18 0"/><circle cx="60" cy="12" r="2" />
        </svg>
      ) : (
        <svg viewBox="0 0 120 118" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M5 0v118M115 0v118M5 10h110M5 30h110M5 50h110M5 70h110M5 90h110M5 110h110"/>
          <path d="M10 0v118M42 0v118M78 0v118M110 0v118" strokeDasharray="1 3" strokeWidth="5"/>
        </svg>
      )}
      <SafeImage src={sportLogoUrl(sport)} width={31} height={31} alt="" />
    </span>
  )
}
