'use client'
import { Pressable } from '@/components/ui/Pressable'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { useEffect, useState } from 'react'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import { nbaBinary, PAINT_MARKETS, type PaintPlayer, type PaintMarket } from '@/lib/nbaPaint'
import { number } from './PaintVisuals'
import styles from './paint.module.css'
export function PaintEstimate({ player, market, game, researchRevision = '' }: { player: PaintPlayer; market: PaintMarket; game: number; researchRevision?: string }) {
  const oddsMode = useNbaOddsMode()
  const key = `${oddsMode}:${game}:${player.id}:${market}:${researchRevision}`
  const [state, setState] = useState<{ key: string; estimate: number | null; games: number } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    const update = async () => { if (pending) return; pending = true
    await fetch(nbaModeHref(`/the-paint/estimate?${new URLSearchParams({ game: String(game), player: String(player.id), market })}`, oddsMode), { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(115000)]) })
      .then(async response => { if (!response.ok) throw new Error('unavailable'); return response.json() })
      .then(data => { if (!controller.signal.aborted) { setState({ key, estimate: data.estimate, games: data.games }); setFailure(null) } })
      .catch(() => { if (!controller.signal.aborted) setFailure(key) }).finally(() => { pending = false }) }
    void update(); const stop = researchRevision.startsWith('frozen:') ? () => {} : watchNbaRefresh(update)
    return () => { controller.abort(); stop() }
  }, [oddsMode, game, player.id, market, key, researchRevision, retry])
  const data = state?.key === key ? state : null, binary = nbaBinary(market)
  return <div className={styles.estimateCard}><span><small>{binary ? 'RECENT FREQUENCY' : 'PROJECTION'}</small><strong>{data?.estimate == null ? '—' : binary ? (data.estimate * 100).toFixed(1) + '%' : number(data.estimate)}</strong></span><div>{data?.estimate == null ? <small role="status">{failure === key ? 'Projection unavailable' : !data ? 'Loading projection…' : 'Limited history'}</small> : <><b>{PAINT_MARKETS.find(item => item.key === market)?.label}</b><small>{data.games} recent appearances</small></>}{failure === key && <Pressable className={styles.filterToggle} onClick={() => { setFailure(null); setRetry(value => value + 1) }}>Retry</Pressable>}</div></div>
}
