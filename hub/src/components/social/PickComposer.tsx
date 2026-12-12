'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { Check, ChevronLeft, ChevronRight, Plus, ScanLine, Search, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { BookLogo, bookName } from '@/components/BookLogo'
import { SafeImage } from '@/components/ui/SafeImage'
import { SiteSelect } from '@/components/ui/SiteSelect'
import { SiteInput } from '@/components/ui/SiteInput'
import { Button } from '@/components/ui/button'
import { Pressable } from '@/components/ui/Pressable'
import { getTeamLogoUrl } from '@slipsurge/core/mlbTeamColors'
import { mlbHeadshot } from '@slipsurge/core/mlb-api'
import { PROP_META } from '@/lib/watchlist'
import { sportLogoUrl } from '@/lib/sportLogos'
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import styles from './PickComposer.module.css'
import { composeListedPick,pickRecordKey,pickMilestoneNeighbors,pickMarketLabel as labelFor,type PickSport as Sport,type PickOffer as Offer,type PickMarket as Market,type PickPlayer as Player,type PickGame as Game,type ComposedPick } from '@/lib/pickComposerTypes'
export type { ComposedPick } from '@/lib/pickComposerTypes'
const PickScreenshotImport=dynamic(()=>import('./PickScreenshotImport').then(module=>module.PickScreenshotImport),{ssr:false})

type RawMlbPlayer = { mlb_id?: number; name: string; team: string; position: string; props?: Record<string, Record<string, unknown>> }
type RawMlbGame = Omit<Game, 'gamePk' | 'gameDate' | 'players'> & { gamePk: string | number; homeLineup?: RawMlbPlayer[]; awayLineup?: RawMlbPlayer[] }

function TeamLogo({ src, abbr }: { src?: string | null; abbr: string }) {
  return src ? <Image src={src} alt="" width={24} height={24} unoptimized className={styles.teamLogo} /> : <span className={styles.teamFallback}>{abbr}</span>
}

function normalizeMlbGames(payload: RawMlbGame[], date: string): Game[] {
  return payload.map(game => ({
    gameKey: game.gameKey,
    gamePk: String(game.gamePk),
    gameDate: date,
    homeAbbr: game.homeAbbr,
    awayAbbr: game.awayAbbr,
    homeTeam: game.homeTeam,
    awayTeam: game.awayTeam,
    homeLogo: getTeamLogoUrl(game.homeAbbr),
    awayLogo: getTeamLogoUrl(game.awayAbbr),
    status: game.status || 'Preview',
    players: [...(game.homeLineup ?? []), ...(game.awayLineup ?? [])]
      .filter(player => player.mlb_id)
      .map((player): Player => ({
        player_id: null,
        mlb_id: player.mlb_id!,
        name: player.name,
        team: player.team,
        position: player.position,
        headshot_url: mlbHeadshot(player.mlb_id!),
        markets: Object.entries(PROP_META).flatMap(([key, meta]) => {
          const prices = player.props?.[key]
          if (!prices) return []
          const offers = Object.entries(prices).flatMap(([vendor, odds]) =>
            typeof odds === 'number' ? [{ vendor, side: 'milestone' as const, odds }] : [])
          return offers.length ? [{ key, prop_type: meta.pickType, label: meta.label, line: null, offers }] : []
        }),
      })),
  }))
}

function selectionKey(market: Market) {
  return `${market.key}::${market.line ?? ''}`
}

export function PickComposer({ legs, onAddLeg, onRemoveLeg, onUpdateLeg, onClose, initialSport = 'NFL', initialGameId, initialPick, mlbAccess = false, allowImport = true, hideLegs = false, requiredBook, lockSport = false }: {
  initialSport?: Sport
  initialGameId?: string
  initialPick?: ComposedPick
  mlbAccess?: boolean
  allowImport?: boolean
  hideLegs?: boolean
  requiredBook?: string
  lockSport?: boolean
  legs: ComposedPick[]
  onAddLeg: (pick: ComposedPick) => void
  onRemoveLeg: (index: number) => void
  onUpdateLeg?: (index:number,pick:ComposedPick)=>void
  onClose: () => void
}) {
  const easternToday = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const lockedSport = legs[0]?.sport ?? (lockSport?initialSport:null)
  const lockedBook = legs[0]?.book ?? requiredBook ?? null
  const [selectedSport, setSelectedSport] = useState<Sport>(initialSport)
  const sport = !mlbAccess && (lockedSport ?? selectedSport) === 'MLB' ? 'NFL' : (lockedSport ?? selectedSport)
  const [gameDate, setGameDate] = useState(easternToday)
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [gameKey, setGameKey] = useState('')
  const [playerQuery, setPlayerQuery] = useState('')
  const [playerOpen, setPlayerOpen] = useState(false)
  const [playerId, setPlayerId] = useState('')
  const [marketId, setMarketId] = useState('')
  const [side, setSide] = useState<Offer['side']>('milestone')
  const [book, setBook] = useState('')
  const playerRef = useRef<HTMLDivElement>(null)
  const [importOpen,setImportOpen]=useState(false)
  const initialPickRef=useRef(initialPick)
  const initialApplied=useRef(false)

  useEffect(() => {
    let cancelled = false
    const endpoint = sport === 'NBA' ? `/api/composer/nba-games?date=${easternToday}` : sport === 'NFL' ? '/api/composer/nfl-games' : `/api/composer/games?date=${easternToday}`
    fetch(endpoint)
      .then(async response => {
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? 'Games are unavailable.')
        return response.json()
      })
      .then(payload => {
        if (cancelled) return
        const date = payload.date ?? easternToday
        setGameDate(date)
        if (initialGameId && sport === initialSport) setGameKey(initialGameId)
        const nextGames:Game[]=sport === 'MLB' ? normalizeMlbGames((payload.games ?? []) as RawMlbGame[], date) : (payload.games ?? [])
        setGames(nextGames)
        const initial=initialPickRef.current
        if(initial&&!initialApplied.current){
          const game=nextGames.find(game=>game.gamePk===initial.game_pk),player=game?.players.find(player=>initial.player_id?player.player_id===initial.player_id:player.mlb_id===initial.mlb_id)
          if(game&&player){setGameKey(game.gameKey);setPlayerId(player.player_id??`mlb:${player.mlb_id}`)
            const market=player.markets.find(market=>market.prop_type===initial.prop_key&&market.line===initial.numeric_line&&market.offers.some(offer=>offer.side===initial.market_side&&offer.vendor===initial.book))
            if(market){initialApplied.current=true;setMarketId(selectionKey(market));setSide(initial.market_side);setBook(initial.book??'')}
          }
        }
      })
      .catch(caught => { if (!cancelled) setError(caught instanceof Error ? caught.message : 'Games are unavailable.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sport, easternToday, initialGameId, initialSport])

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (playerRef.current && !playerRef.current.contains(event.target as Node)) setPlayerOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const game = games.find(item => item.gameKey === gameKey) ?? null
  const players = useMemo(() => game?.players ?? [], [game])
  const basePlayer = players.find(item => (item.player_id ?? `mlb:${item.mlb_id}`) === playerId) ?? null
  const [playerMarkets,setPlayerMarkets]=useState<{game:string;player:string;markets:Market[]}|null>(null)
  const player=basePlayer&&playerMarkets?.game===gameKey&&playerMarkets.player===playerId?{...basePlayer,markets:playerMarkets.markets}:basePlayer
  useEffect(()=>{
    if(!playerId||!gameKey||sport==='MLB')return
    const controller=new AbortController()
    const endpoint=sport==='NBA'?'/api/composer/nba-games':'/api/composer/nfl-games'
    void fetch(endpoint+'?'+new URLSearchParams({date:gameDate,game:gameKey,player:playerId}),{signal:controller.signal,cache:'no-store'}).then(async response=>{if(!response.ok)return;const payload=await response.json();const selected=payload.games?.find((game:Game)=>game.gameKey===gameKey)?.players?.find((player:Player)=>player.player_id===playerId);if(!controller.signal.aborted&&selected){setPlayerMarkets({game:gameKey,player:playerId,markets:selected.markets});setGames(previous=>previous.map(game=>game.gameKey===gameKey?{...game,players:game.players.map(player=>player.player_id===playerId?selected:player)}:game))}}).catch(()=>null)
    return()=>controller.abort()
  },[sport,playerId,gameKey,gameDate])
  const filteredPlayers = useMemo(() => {
    const query = playerQuery.trim().toLowerCase()
    return query ? players.filter(item => `${item.name} ${item.team} ${item.position}`.toLowerCase().includes(query)) : players
  }, [playerQuery, players])
  const market = player?.markets.find(item => selectionKey(item) === marketId) ?? null
  const sides = market ? Array.from(new Set(market.offers.map(offer => offer.side))) : []
  const offers = market?.offers.filter(offer => offer.side === side && (!lockedBook || offer.vendor === lockedBook)) ?? []
  const selectedOffer = offers.find(offer => offer.vendor === book) ?? null

  function chooseSport(next: Sport) {
    if (lockedSport || next === sport) return
    setSelectedSport(next)
    setLoading(true)
    setError('')
    setGames([])
    chooseGame('')
  }

  function chooseGame(next: string) {
    setGameKey(next)
    setPlayerId('')
    setPlayerQuery('')
    setMarketId('')
    setBook('')
  }

  function choosePlayer(next: Player) {
    setPlayerId(next.player_id ?? `mlb:${next.mlb_id}`)
    setPlayerQuery('')
    setPlayerOpen(false)
    setMarketId('')
    setBook('')
  }

  function chooseMarket(nextId: string) {
    setMarketId(nextId)
    const nextMarket = player?.markets.find(item => selectionKey(item) === nextId)
    const nextSides = nextMarket ? Array.from(new Set(nextMarket.offers.map(offer => offer.side))) : []
    const nextSide = nextSides.includes('over') ? 'over' : nextSides[0] ?? 'milestone'
    setSide(nextSide)
    setBook(nextMarket?.offers.find(offer => offer.side === nextSide && (!lockedBook || offer.vendor === lockedBook))?.vendor ?? '')
  }

  function chooseSide(next: Offer['side']) {
    setSide(next)
    setBook(market?.offers.find(offer => offer.side === next && (!lockedBook || offer.vendor === lockedBook))?.vendor ?? '')
  }

  function addLeg() {
    if (!game || game.status!=='Preview' || !player || !market || !selectedOffer || legs.length>=30) return
    const next=composeListedPick(sport,game,player,market,selectedOffer)
    if(legs.some(leg=>pickRecordKey(leg)===pickRecordKey(next))){setError('That selection is already in this draft.');return}
    onAddLeg(next)
    setPlayerId('')
    setPlayerQuery('')
    setMarketId('')
    setBook('')
  }

  return (
    <section className={styles.composer} aria-label="Add a structured pick">
      <header className={styles.header}>
        <div>
          <strong>Pick builder</strong>
          {legs.length > 1 && <span className={styles.eyebrow}>{legs.length}-leg parlay</span>}
        </div>
        <div className={styles.headerActions}>{allowImport&&<Pressable type="button" className={styles.importButton} onClick={()=>setImportOpen(true)} disabled={loading||legs.length>=30}><ScanLine size={17} aria-hidden="true"/>Import screenshot</Pressable>}<Pressable type="button" onClick={onClose} className={styles.iconButton} aria-label="Close pick builder"><X size={16} /></Pressable></div>
      </header>

      <div className={styles.sportTabs} aria-label="Sport">
        {([...(mlbAccess ? ['MLB'] : []), 'NFL', 'NBA'] as Sport[]).map(item => (
          <Pressable key={item} type="button" data-active={sport === item} aria-pressed={sport === item} disabled={!!lockedSport && lockedSport !== item} onClick={() => chooseSport(item)}>
            <SafeImage src={sportLogoUrl(item)} alt="" className={styles.sportLogo} /> {item}
          </Pressable>
        ))}
      </div>

      {!hideLegs&&legs.length > 0 && <div className={styles.legs}>
        {legs.map((leg, index) => <article className={styles.leg} key={`${leg.player_name}:${leg.prop_key}:${index}`}>
          <span className={styles.legIndex}>{index + 1}</span>
          <BookLogo vendor={leg.book ?? ''} size={17} />
          <div><strong>{leg.player_name}</strong><small>{leg.line}</small>{onUpdateLeg&&(()=>{const scoped=games.map(game=>({...game,players:game.players.map(player=>playerMarkets?.game===game.gameKey&&playerMarkets.player===(player.player_id??`mlb:${player.mlb_id}`)?{...player,markets:playerMarkets.markets}:player)})),neighbors=pickMilestoneNeighbors(leg,scoped,legs.filter((_,i)=>i!==index));return(neighbors.lower||neighbors.higher)&&<span className={styles.rungControls}><Pressable type="button" disabled={!neighbors.lower} onClick={()=>neighbors.lower&&onUpdateLeg(index,neighbors.lower)} aria-label={`Lower milestone for ${leg.player_name}`}><ChevronLeft size={15} aria-hidden="true"/>{neighbors.lower?`${neighbors.lower.numeric_line}+`:'Lower'}</Pressable><Pressable type="button" disabled={!neighbors.higher} onClick={()=>neighbors.higher&&onUpdateLeg(index,neighbors.higher)} aria-label={`Higher milestone for ${leg.player_name}`}>{neighbors.higher?`${neighbors.higher.numeric_line}+`:'Higher'}<ChevronRight size={15} aria-hidden="true"/></Pressable></span>})()}</div>
          <b>{leg.odds != null && leg.odds > 0 ? `+${leg.odds}` : leg.odds}</b>
          <Pressable type="button" onClick={() => onRemoveLeg(index)} aria-label={`Remove ${leg.player_name}`}><X size={13} /></Pressable>
        </article>)}
      </div>}

      <div className={styles.steps}>
        <label className={styles.field}>
          <span>Game <small>{gameDate}</small></span>
          <SiteSelect aria-label="Game" value={gameKey} onValueChange={chooseGame} disabled={loading || !games.length}
            options={[{ value: '', label: loading ? 'Loading schedule…' : games.length ? 'Choose a matchup' : 'No available games' }, ...games.map(item => ({ value: item.gameKey, disabled: item.status !== 'Preview', label: `${item.awayAbbr} @ ${item.homeAbbr}${item.gameTime ? ` · ${item.gameTime}` : ''}${item.status !== 'Preview' ? ' · Started' : ''}` }))]} />
        </label>

        {game && <div className={styles.matchupCard}>
          <TeamLogo src={sportTeamLogoUrl(sport, game.awayAbbr) ?? game.awayLogo} abbr={game.awayAbbr} /><strong>{game.awayAbbr}</strong><span>@</span>
          <TeamLogo src={sportTeamLogoUrl(sport, game.homeAbbr) ?? game.homeLogo} abbr={game.homeAbbr} /><strong>{game.homeAbbr}</strong>
        </div>}

        {game && <div className={styles.field} ref={playerRef}>
          <span>Player</span>
          {player ? <div className={styles.selectedPlayer}>
            <PlayerAvatar playerId={player.player_id} headshot={player.headshot_url} sport={sport} teamLogo={sportTeamLogoUrl(sport, player.team) ?? player.team_logo_url} teamAbbr={player.team} name={player.name} size={34} />
            <div><strong>{player.name}</strong><small>{player.team} · {player.position}</small></div>
            <Check size={15} />
            <Pressable type="button" onClick={() => setPlayerId('')} aria-label="Change player"><X size={14} /></Pressable>
          </div> : <div className={styles.playerSearch}>
            <SiteInput aria-label="Search players in this matchup" value={playerQuery} onChange={event => { setPlayerQuery(event.target.value); setPlayerOpen(true) }} onFocus={() => setPlayerOpen(true)} placeholder="Search this matchup" leftIcon={<Search size={16} aria-hidden="true" />} />
            {playerOpen && <div className={styles.playerMenu}>
              {filteredPlayers.length ? filteredPlayers.map(item => <Pressable type="button" key={item.player_id ?? item.mlb_id} onClick={() => choosePlayer(item)}>
                <PlayerAvatar playerId={item.player_id} headshot={item.headshot_url} sport={sport} teamLogo={sportTeamLogoUrl(sport, item.team) ?? item.team_logo_url} teamAbbr={item.team} name={item.name} size={30} />
                <span><strong>{item.name}</strong><small>{item.team} · {item.position}</small></span>
              </Pressable>) : <p>No matching players</p>}
            </div>}
          </div>}
        </div>}

        {player && <div className={styles.marketGrid}>
          <label className={styles.field}><span>Market</span><SiteSelect aria-label="Market" value={marketId} onValueChange={chooseMarket} options={[{ value: '', label: 'Choose a market' }, ...player.markets.map(item => ({ value: selectionKey(item), label: `${item.label}${item.line == null ? '' : ` · ${item.line}`}` }))]} /></label>
          {market && sides.length > 1 && <label className={styles.field}><span>Side</span><SiteSelect aria-label="Side" value={side} onValueChange={value => chooseSide(value as Offer['side'])} options={sides.map(item => ({ value: item, label: item === 'over' ? 'Over' : item === 'under' ? 'Under' : 'To happen' }))} /></label>}
          {market && <label className={styles.field}><span>Sportsbook</span><SiteSelect aria-label="Sportsbook" value={book} onValueChange={setBook} disabled={!offers.length} options={[{ value: '', label: offers.length ? 'Choose a book' : `Not available${lockedBook ? ` on ${lockedBook}` : ''}` }, ...offers.map(offer => ({ value: offer.vendor, label: `${bookName(offer.vendor)} · ${offer.odds > 0 ? '+' : ''}${offer.odds}` }))]} /></label>}
        </div>}
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {market && selectedOffer && <footer className={styles.summary}>
        <div><BookLogo vendor={selectedOffer.vendor} size={20} /><span><strong>{player?.name}</strong><small>{labelFor(market, side)}</small></span></div>
        <b>{selectedOffer.odds > 0 ? '+' : ''}{selectedOffer.odds}</b>
        <Button type="button" onClick={addLeg}><Plus size={15} /> Add leg</Button>
      </footer>}
      {importOpen&&<PickScreenshotImport sport={sport} games={games} existing={legs} mlbAccess={mlbAccess} onSportChange={chooseSport} onAdd={(picks,catalog)=>{setGames(catalog);picks.forEach(onAddLeg);setImportOpen(false)}} onClose={()=>setImportOpen(false)}/>}
    </section>
  )
}
