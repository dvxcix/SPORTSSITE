'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'

const Picks = dynamic(() => import('@/components/dugout/MyPicksPanel').then(module => module.MyPicksButton), { ssr: false })
const Watchlist = dynamic(() => import('@/components/dugout/WatchlistPanel').then(module => module.WatchlistButton), { ssr: false })

/** Keep event listeners cheap. Post cards and composers load on first use. */
export function SavedResearchHosts() {
  const [picks, setPicks] = useState(false)
  const [watchlist, setWatchlist] = useState(false)
  useEffect(() => {
    const showPicks = () => setPicks(true)
    const showWatchlist = () => setWatchlist(true)
    window.addEventListener('ss:open-my-picks', showPicks)
    window.addEventListener('ss:open-watchlist', showWatchlist)
    return () => {
      window.removeEventListener('ss:open-my-picks', showPicks)
      window.removeEventListener('ss:open-watchlist', showWatchlist)
    }
  }, [])
  return <div hidden inert aria-hidden="true">{picks && <Picks initialOpen/>}{watchlist && <Watchlist initialOpen/>}</div>
}
