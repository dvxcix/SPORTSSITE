import { SafeImage } from '@/components/ui/SafeImage'
import styles from './CommunityCover.module.css'

/** Custom banners stay untouched; logo-only communities retain their own identity. */
export function CommunityCover({ banner, avatar, priority = false }: { banner?: string | null; avatar?: string | null; priority?: boolean }) {
  return <div className={styles.cover} data-ambient={!banner} aria-hidden="true">
    <SafeImage src={banner || avatar} alt="" width={1200} height={400} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}/>
  </div>
}
