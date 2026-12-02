import styles from './QuoteObserved.module.css'

const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/New_York' })
const full = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'America/New_York' })

/** Source observation time, not the page fetch or cache time. */
export function QuoteObserved({ at }: { at?: string | null }) {
  if (!at || !Number.isFinite(Date.parse(at))) return null
  const date = new Date(at)
  return <time className={styles.observed} dateTime={at} title={`Quote observed ${full.format(date)} ET`} aria-label={`Quote observed ${full.format(date)} ET`}>{clock.format(date)} ET</time>
}
