'use client'

import { useRouter } from 'next/navigation'
import { SiteSelect } from '@/components/ui/SiteSelect'
import styles from './FeedSportFilter.module.css'

/** One sport control; the timeline tabs keep their existing filter and sport. */
export function FeedSportFilter({ sport, filter, mlbAccess }: { sport?: string; filter: string; mlbAccess: boolean }) {
  const router = useRouter()
  return <div className={`ss-feed-sport-select ${styles.filter}`}>
    <SiteSelect value={sport ?? 'All'} aria-label="Feed sport" branding="sport" onValueChange={value => {
      const query = new URLSearchParams({ filter })
      if (value !== 'All') query.set('sport', value)
      router.push(`/feed?${query}`)
    }} options={['All', ...(mlbAccess ? ['MLB'] : []), 'NFL', 'NBA'].map(league => ({ value: league, label: league === 'All' ? 'All sports' : league }))} />
  </div>
}
