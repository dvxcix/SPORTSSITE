'use client'

import { LeagueMark } from '@/components/sports/LeagueMark'
import { Pressable } from '@/components/ui/Pressable'

import { useEffect, useState } from 'react'
import { Check, Loader2, Search, X } from 'lucide-react'
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { SafeImage } from '@/components/ui/SafeImage'
import { FAVORITE_PLAYERS_PER_SPORT, MLB_FAVORITE_TEAMS, favoritePlayerImages, favoritePlayerKey, favoritePlayerSport, favoriteSearchPlayers, favoriteTeamSelected, toggleFavoriteTeam, type FavoritePlayer, type FavoriteSport, type FavoriteTeam } from '@/lib/sportFavorites'
import { useAuth } from '@/context/AuthContext'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import styles from './FavoritePicker.module.css'

export function FavoritePicker({ teams, players, sports = [], allowNba = true, onTeamsChange, onPlayersChange }: {
  teams: string[]; players?: FavoritePlayer[]; sports?: string[]; allowNba?: boolean
  onTeamsChange: (teams: string[]) => void; onPlayersChange?: (players: FavoritePlayer[]) => void
}) {
  const { profile } = useAuth()
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const [chosenSport, setSport] = useState<FavoriteSport>(() => allowNba && sports.includes('NBA') ? 'nba' : 'nfl')
  const sport = chosenSport === 'mlb' && !mlbAccess ? 'nfl' : chosenSport
  const [catalog, setCatalog] = useState<FavoriteTeam[]>(MLB_FAVORITE_TEAMS)
  const [catalogError, setCatalogError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FavoritePlayer[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const searchEnabled = Boolean(onPlayersChange)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/account/favorites', { signal: controller.signal, cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error('Unavailable'); return response.json() })
      .then(data => { if (!Array.isArray(data.catalog)) throw new Error('Unavailable'); if (!controller.signal.aborted) { setCatalog(data.catalog); setCatalogError(false) } })
      .catch(() => { if (!controller.signal.aborted) setCatalogError(true) })
    return () => controller.abort()
  }, [attempt])
  useEffect(() => {
    if (query.trim().length < 2 || !searchEnabled) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSearching(true); setSearchError(false)
      fetch(sport === 'nba' ? `/api/account/favorites/players?q=${encodeURIComponent(query.trim())}` : `/api/search/${sport === 'mlb' ? 'sports' : sport}?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        .then(async response => { if (!response.ok) throw new Error('Unavailable'); return response.json() })
        .then(data => { if (!controller.signal.aborted) setResults(favoriteSearchPlayers(sport, data.players)) })
        .catch(() => { if (!controller.signal.aborted) { setResults([]); setSearchError(true) } })
        .finally(() => { if (!controller.signal.aborted) setSearching(false) })
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query, sport, searchEnabled])
  const selectedPlayers = (players ?? []).filter(player => favoritePlayerSport(player) === sport && (allowNba || sport !== 'nba'))
  const visibleCatalog = catalog.filter(team => (allowNba || team.sport !== 'nba') && (mlbAccess || team.sport !== 'mlb'))
  function changeQuery(value: string) { setQuery(value); setResults([]); setSearching(value.trim().length >= 2); setSearchError(false) }
  function changeSport(value: FavoriteSport) { setSport(value); changeQuery('') }
  function addPlayer(player: FavoritePlayer) {
    if (!onPlayersChange || selectedPlayers.length >= FAVORITE_PLAYERS_PER_SPORT) return
    if (!(players ?? []).some(item => favoritePlayerKey(item) === favoritePlayerKey(player))) onPlayersChange([...(players ?? []), player])
    changeQuery('')
  }
  return <div className={`${styles.picker} space-y-5`}>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Favorite league">
      {([...(mlbAccess ? ['mlb'] : []), 'nfl', ...(allowNba ? ['nba'] : [])] as FavoriteSport[]).map(league => <Pressable key={league} type="button" aria-pressed={sport === league} onClick={() => changeSport(league)} className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${sport === league ? 'border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]' : 'border-[rgba(var(--line-rgb),0.1)] text-[var(--text-2)] hover:bg-[rgba(var(--contrast-rgb),0.05)]'}`}><LeagueMark sport={league} />{league.toUpperCase()}</Pressable>)}
    </div>
    <section aria-label={`Favorite ${sport.toUpperCase()} teams`}>
      <h3 className="mb-3 text-xs font-bold text-[var(--text-2)]">Favorite teams</h3>
      <div className={styles.teams}>
        {visibleCatalog.filter(team => team.sport === sport).map(team => {
          const selected = favoriteTeamSelected(team, teams, visibleCatalog, sports)
          return <Pressable key={team.key} type="button" aria-pressed={selected} onClick={() => onTeamsChange(toggleFavoriteTeam(team, teams, visibleCatalog, sports))} className={`flex min-h-12 items-center gap-2 rounded-xl border p-2 text-left text-[12px] font-semibold transition ${selected ? 'border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]' : 'border-[rgba(var(--line-rgb),0.07)] bg-[rgba(var(--contrast-rgb),0.02)] text-[var(--text-2)] hover:border-[rgba(var(--line-rgb),0.2)]'}`}><SafeImage src={sportTeamLogoUrl(team.sport, team.abbr) ?? team.logo} alt="" className="size-7 shrink-0 object-contain"/><span className="min-w-0 flex-1 leading-4">{team.name}</span>{selected && <Check size={13} className="shrink-0"/>}</Pressable>
        })}
      </div>
      {sport !== 'mlb' && visibleCatalog.every(team => team.sport !== sport) && <p className="mt-2 text-xs text-[var(--text-2)]">{catalogError ? <>Teams could not be loaded. <Pressable type="button" className="text-[var(--accent)] underline" onClick={() => setAttempt(value => value + 1)}>Try again</Pressable></> : 'Loading teams…'}</p>}
    </section>
    {onPlayersChange && <section aria-label="Favorite players">
      <div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-bold text-[var(--text-2)]">Favorite {sport.toUpperCase()} players</h3><span className="text-[12px] text-[var(--text-3)]">{selectedPlayers.length}/{FAVORITE_PLAYERS_PER_SPORT}</span></div>
      {selectedPlayers.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{selectedPlayers.map(player => {
        const artwork = favoritePlayerImages(player)
        return <span key={favoritePlayerKey(player)} className="flex items-center gap-2 rounded-full border border-[rgba(var(--line-rgb),0.1)] bg-[rgba(var(--contrast-rgb),0.05)] py-1 pl-1.5 pr-1"><PlayerAvatar playerId={'player_id' in player ? player.player_id : null} headshot={artwork.headshot} teamLogo={artwork.logo} teamAbbr={player.team} sport={favoritePlayerSport(player)} name={player.name} size={28}/><span className="text-xs font-semibold text-[var(--text-1)]">{player.name}</span><Pressable type="button" className="grid size-8 place-items-center rounded-full text-[var(--text-2)] hover:bg-[color-mix(in_srgb,var(--red)_10%,transparent)] hover:text-[var(--red)]" aria-label={`Remove ${player.name}`} onClick={() => onPlayersChange((players ?? []).filter(item => favoritePlayerKey(item) !== favoritePlayerKey(player)))}><X size={13}/></Pressable></span>
      })}</div>}
      <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-[var(--text-3)]"/><input value={query} onChange={event => changeQuery(event.target.value)} aria-label={`Search favorite ${sport.toUpperCase()} players`} placeholder={`Search ${sport.toUpperCase()} players…`} maxLength={64} disabled={selectedPlayers.length >= FAVORITE_PLAYERS_PER_SPORT} className="w-full rounded-xl border border-[rgba(var(--line-rgb),0.1)] bg-[var(--surface)] py-3 pl-9 pr-3 text-sm text-[var(--text-1)] outline-none transition focus:border-[color-mix(in_srgb,var(--accent)_50%,transparent)] disabled:opacity-50"/></div>
      {query.trim().length >= 2 && <div className="mt-2 overflow-hidden rounded-xl border border-[rgba(var(--line-rgb),0.1)] bg-[var(--overlay)]" aria-live="polite">
        {searching ? <p className="flex items-center gap-2 p-3 text-xs text-[var(--text-2)]"><Loader2 size={14} className="animate-spin"/>Searching…</p> : searchError ? <p className="p-3 text-xs text-[var(--text-2)]">Search is unavailable. Try again shortly.</p> : !results.length ? <p className="p-3 text-xs text-[var(--text-2)]">No players found.</p> : results.map(player => {
          const artwork = favoritePlayerImages(player), selected = (players ?? []).some(item => favoritePlayerKey(item) === favoritePlayerKey(player))
          return <Pressable key={favoritePlayerKey(player)} type="button" disabled={selected} onClick={() => addPlayer(player)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-[rgba(var(--contrast-rgb),0.05)] disabled:opacity-50"><PlayerAvatar playerId={'player_id' in player ? player.player_id : null} headshot={artwork.headshot} teamLogo={artwork.logo} teamAbbr={player.team} sport={favoritePlayerSport(player)} name={player.name} size={32}/><span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-1)]">{player.name}</span>{selected && <Check size={15} className="text-[var(--accent)]"/>}</Pressable>
        })}
      </div>}
    </section>}
  </div>
}
