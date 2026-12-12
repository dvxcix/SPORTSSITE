'use client'
import { Pressable } from '@/components/ui/Pressable'
import { useRef, useState } from 'react'
import { Star, ArrowUpRight } from 'lucide-react'
import { useWatchlist } from '@/context/WatchlistContext'
import { nbaPrice, nbaTarget, nbaOdds, nbaSelectionKey, PAINT_MARKETS, type PaintGame, type PaintPlayer, type PaintProp } from '@/lib/nbaPaint'
import styles from './paint.module.css'
import { nbaFirstLabel } from '@/lib/nbaFirstBasketMarkets'
import { publicWorkspaceAccessOr } from '@/lib/publicWorkspaceClient'
export function PaintPickActions({ player, offer, side, game }: { player: Pick<PaintPlayer,'id'|'first_name'|'last_name'|'team'|'position'|'headshot'>; offer: PaintProp; side: 'over' | 'under'; game: PaintGame }) {
  const watchlist = useWatchlist(); const lock = useRef(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  const key = nbaSelectionKey(player.id, offer, side)
  const existing = watchlist.items.find(i => i.sport.toLowerCase() === 'nba' && i.game_pk === String(game.id) && i.prop_key === key && i.book === offer.vendor && i.status === 'pending')
  const odds = nbaPrice(offer, side)
  const starts = Date.parse(game.datetime ?? game.status); const closed = !Number.isFinite(starts) || !['scheduled', 'unknown', undefined].includes(game.status_state)
  const label = `${nbaTarget(offer, side)} ${nbaFirstLabel(offer.prop_type) ?? PAINT_MARKETS.find(m => m.key === offer.prop_type)?.label ?? offer.prop_type}`
  async function save() {
    if (lock.current || closed || odds == null) return
    // This clock read runs only in the click handler, immediately before saving.
    // eslint-disable-next-line react-hooks/purity
    if (starts <= Date.now()) { setError('Game already started.'); return }
    lock.current = true; setBusy(true); setError('')
    try { if (existing) await watchlist.remove(existing.id); else await watchlist.add({ sport: 'nba', game_pk: String(game.id), game_date: game.date, mlb_id: null, player_name: `${player.first_name} ${player.last_name}`, team: player.team.abbreviation, position: player.position, headshot_url: player.headshot, prop_key: key, prop_label: label, line: offer.line_value, book: offer.vendor, odds, odds_by_book: { [offer.vendor]: odds } }) }
    catch { setError('Could not save. Try again.') } finally { lock.current = false; setBusy(false) }
  }
  return <span className={styles.pickActions}><Pressable type="button" aria-label={`${existing ? 'Remove' : 'Save'} ${player.first_name} ${player.last_name}, ${label}, ${offer.vendor}, ${nbaOdds(odds)}`} aria-pressed={!!existing} disabled={busy || odds == null || closed} onClick={() => publicWorkspaceAccessOr(() => void save())} className={existing ? styles.saved : undefined}><Star size={16} fill={existing ? 'currentColor' : 'none'}/></Pressable>{existing && <Pressable type="button" aria-label="Review saved picks" onClick={() => window.dispatchEvent(new Event('ss:open-watchlist'))}><ArrowUpRight size={16}/></Pressable>}{error && <small role="alert">{error}</small>}</span>
}
