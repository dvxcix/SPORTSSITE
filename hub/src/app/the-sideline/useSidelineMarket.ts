'use client'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { watchBookUpdates } from '@/lib/watchBookUpdates'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SidelineOddsBoard } from '@/lib/nflOddsTypes'
import type { SidelineOddsFrame } from './types'
import type { SidelineGameState } from './types'
import { unpackSidelineBoard, type PackedOdds } from '@/lib/sidelineWire'
import type { NflTouchdownEvent } from '@/lib/nflTouchdownFeed'
import type { NflOddsBoardPhase } from '@/lib/nflOddsBoardTrust'
import { startNflPolling } from '@/lib/nflPolling'
import { withGameAvailability } from '@/lib/nflAvailability'
import { useNflAvailabilityBoard } from './useNflResearchBoard'

export function useSidelineMarket(
  gameId: string,
  initialOdds: SidelineOddsBoard,
  initialGameState: SidelineGameState | null,
  initialTouchdowns: NflTouchdownEvent[] | null,
  initialTimeline: string[],
  initialCapture?: string | null,
  oddsBoardOpen = false,
  extraPlayers = '', extraMarket = '', extraBook = 'all',
) {
  const [current, setCurrent] = useState(initialOdds)
  const [gameState, setGameState] = useState(initialGameState)
  const [touchdowns, setTouchdowns] = useState(initialTouchdowns)
  const [times, setTimes] = useState<string[]>(initialTimeline)
  const [selectedAt, setSelectedAt] = useState<string | null>(initialCapture ?? null)
  const [frame, setFrame] = useState<SidelineOddsFrame | null>(null)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [oddsBoardPhase, setOddsBoardPhase] = useState<NflOddsBoardPhase|null>(null)
  const cache = useRef(new Map<string, SidelineOddsFrame>())
  const inFlight = useRef(new Map<string, Promise<SidelineOddsFrame>>())
  const slots = useRef({ active: 0, waiting: [] as (() => void)[] })
  const loadFrame = useCallback((at: string, foreground = true) => {
    const cached = cache.current.get(at)
    if (cached) return Promise.resolve(cached)
    const pending = inFlight.current.get(at)
    if (pending) return pending
    const acquire = new Promise<void>(resolve => {
      if (slots.current.active < 3) { slots.current.active++; resolve() }
      else if (foreground) slots.current.waiting.unshift(resolve)
      else slots.current.waiting.push(resolve)
    })
    const request = acquire.then(() => fetch('/the-sideline/market?packed=1&game=' + encodeURIComponent(gameId) + '&at=' + encodeURIComponent(at), {
      signal: AbortSignal.timeout(20000),
    })).then(async response => {
      if (!response.ok) throw new Error('Capture unavailable')
      const data = await response.json() as { frame: (Omit<SidelineOddsFrame,'board'> & {board:SidelineOddsBoard|PackedOdds}) | null }
      if (!data.frame) throw new Error('No odds at this capture')
      const frame={...data.frame,board:unpackSidelineBoard(data.frame.board)}
      cache.current.set(at, frame)
      // Bound memory without throwing away a stop every few slider movements.
      if (cache.current.size > 64) cache.current.delete(cache.current.keys().next().value!)
      return frame
    }).finally(() => {
      inFlight.current.delete(at)
      const next = slots.current.waiting.shift()
      if (next) next()
      else slots.current.active--
    })
    inFlight.current.set(at, request)
    return request
  }, [gameId])
  const timeline = useMemo(() => [...new Set([
    ...times,
    ...(current.capturedAt ? [new Date(current.capturedAt).toISOString()] : []),
    ...(current.picksCapturedAt ? [new Date(current.picksCapturedAt).toISOString()] : []),
  ])].sort(), [times, current.capturedAt, current.picksCapturedAt])
  const index = selectedAt == null ? Math.max(0, timeline.length - 1) : Math.max(0, timeline.indexOf(selectedAt))

  useEffect(() => {
    const controller = new AbortController()
    let updating = false
    const update = async (pollSignal: AbortSignal) => {
      if(updating)return
      updating=true
      try {
        const signal = AbortSignal.any([controller.signal, pollSignal, AbortSignal.timeout(20000)])
        const base = '/the-sideline/market?packed=1&game=' + encodeURIComponent(gameId) + (oddsBoardOpen?'&oddsBoardToken=only':'&'+new URLSearchParams({extra_players:extraPlayers,extra_market:extraMarket,extra_book:extraBook}))
        const currentResponse = await fetch(base, { signal })
        if(oddsBoardOpen&&(currentResponse.status===401||currentResponse.status===403)){
          if(!controller.signal.aborted)setOddsBoardPhase({gameId,token:null,observedAt:null,checkedAt:Date.now(),accessDenied:true})
          return
        }
        if (!currentResponse.ok) throw new Error('Refresh unavailable')
        const currentData = await currentResponse.json()
        if (controller.signal.aborted) return
        if (oddsBoardOpen) {
          const phase=currentData.oddsBoardToken,observed=typeof phase?.observedAt==='string'?Date.parse(phase.observedAt):NaN
          const wellFormed=typeof phase?.token==='string'&&/^[a-f0-9]{64}$/.test(phase.token)&&Number.isFinite(observed)
          const received=Date.now(), wait=observed-received
          if(wellFormed&&wait>0&&wait<=5000){
            // A matching check that arrives early is still pending. Keep the
            // original proof and its deadlines. Do not mask a different token.
            setOddsBoardPhase(previous=>previous?.gameId===gameId&&previous.token===phase.token
              ?previous
              :{gameId,token:null,observedAt:null,checkedAt:received,accessDenied:previous?.gameId===gameId&&previous.accessDenied})
            await new Promise(resolve=>setTimeout(resolve,wait+1))
            if(controller.signal.aborted)return
            signal.throwIfAborted()
          }
          const valid=wellFormed&&observed<=Date.now()
          setOddsBoardPhase({gameId,token:valid?phase.token:null,observedAt:valid?phase.observedAt:null,checkedAt:Date.now()})
          if(currentData.gameState)setGameState(currentData.gameState)
          return
        }
        setError(previous => previous === 'Refresh unavailable. Showing the last loaded capture.' ? '' : previous)
        setTimes(previous => { const next: string[]=currentData.timeline ?? []; return previous.length===next.length && previous.every((at,i)=>at===next[i]) ? previous : next })
        if (currentData.odds) { const next=unpackSidelineBoard(currentData.odds); setCurrent(previous => JSON.stringify(previous)===JSON.stringify(next) ? previous : next) }
        if ('gameState' in currentData) setGameState(currentData.gameState ?? null)
        if (Array.isArray(currentData.touchdowns)) setTouchdowns(currentData.touchdowns)
      } catch {
        if (!controller.signal.aborted) {
          if(oddsBoardOpen)setOddsBoardPhase(previous=>({gameId,token:null,observedAt:null,checkedAt:Date.now(),accessDenied:previous?.gameId===gameId&&previous.accessDenied}))
          else setError('Refresh unavailable. Showing the last loaded capture.')
        }
        throw new Error('Market refresh failed')
      } finally { updating=false }
    }
    const stop = startNflPolling(update, { immediate: refreshKey > 0 || !!extraPlayers || !!extraMarket, ...(oddsBoardOpen?{resumeDelay:()=>16000+Math.random()*4000}:{}) })
    const stopBooks=watchBookUpdates('nfl',()=>update(controller.signal))
    return () => { stopBooks();controller.abort(); stop() }
  }, [gameId, refreshKey, oddsBoardOpen, extraPlayers, extraMarket, extraBook])

  useEffect(() => {
    if (!selectedAt) return
    let active = true
    const timer = window.setTimeout(() => { void (async () => {
      try {
        const loaded = await loadFrame(selectedAt)
        if (active) setFrame(loaded)
      } catch {
        if (active) setError('That capture could not load. Showing the previous board; retry or choose another stop.')
      }
    })() }, 75)
    return () => { active = false; window.clearTimeout(timer) }
  }, [loadFrame, selectedAt, refreshKey])

  // Warm adjacent stops only after the viewer selects history, not on every mount.
  useEffect(() => {
    if (!selectedAt || document.visibilityState === 'hidden' || navigator.onLine === false) return
    let active = true
    const queue = [timeline[index - 1], timeline[index + 1]]
      .filter((at): at is string => Boolean(at) && !cache.current.has(at))
    const worker = async () => {
      while (active && queue.length) {
        const at = queue.shift()!
        try { await loadFrame(at, false) } catch { /* Explicit selection supplies retry UI. */ }
      }
    }
    void worker()
    return () => { active = false }
  }, [timeline, index, loadFrame, selectedAt])

  const select = useCallback((next: number) => {
    setError('')
    const at = next === timeline.length - 1 ? null : timeline[next] ?? null
    if (at) {
      const cached = cache.current.get(at)
      if (cached) setFrame(cached)
      else {
        const target = timeline.indexOf(at)
        const nearest = [...cache.current.entries()].sort((a, b) => Math.abs(timeline.indexOf(a[0]) - target) - Math.abs(timeline.indexOf(b[0]) - target))[0]?.[1]
        if (nearest) setFrame(nearest)
      }
    }
    setSelectedAt(at)
  }, [timeline])
  const retry = () => { setError(''); setRefreshKey(value => value + 1) }
  const selectedBoard = useMemo(() => selectedAt == null ? current : withGameAvailability(frame?.board ?? current, current), [selectedAt, frame, current])
  const board = useNflAvailabilityBoard(selectedBoard)
  return {
    board, current, gameState, touchdowns, timeline, index, select, retry, error, oddsBoardPhase:oddsBoardOpen&&oddsBoardPhase?.gameId===gameId?oddsBoardPhase:null,
    selectedCapture: selectedAt,
    loading: selectedAt != null && frame?.capturedAt !== selectedAt && !error,
    capturedAt: selectedAt == null ? current.capturedAt : frame?.capturedAt ?? current.capturedAt,
  }
}
