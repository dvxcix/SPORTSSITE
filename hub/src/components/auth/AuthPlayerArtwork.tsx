import Image from 'next/image'
import { sportTeamBackground, sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import styles from './AuthExperience.module.css'

const players = [
  { sport: 'nba', team: 'LAL', name: 'Austin Reaves', league: 'NBA', portrait: 'https://cdn.nba.com/headshots/nba/latest/1040x760/1630559.png' },
  { sport: 'nfl', team: 'TB', name: 'Cade Otton', league: 'NFL', portrait: 'https://static.www.nfl.com/image/upload/t_player_profile_landscape/f_auto/league/yanr6h9aplae3jyzimf7' },
] as const

export function AuthPlayerArtwork() {
  return <div className={styles.playerStage} aria-hidden="true">
    {players.map(player => <div key={player.sport} className={styles.playerCard} data-sport={player.sport} style={{ background: sportTeamBackground(player.sport, player.team) }}>
      <div className={styles.playerTeam}><Image src={sportTeamLogoUrl(player.sport, player.team)!} alt="" width={30} height={30} unoptimized /><span>{player.league}</span></div>
      <Image className={styles.playerPortrait} src={player.portrait} alt="" width={400} height={300} sizes="260px" unoptimized />
      <span className={styles.playerName}>{player.name}</span>
    </div>)}
  </div>
}
