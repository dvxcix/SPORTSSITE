'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown, LockKeyhole, MessageCircle, Search, Users } from 'lucide-react'
import { SafeImage } from '@/components/ui/SafeImage'
import { sportLogoUrl } from '@/lib/sportLogos'
import { communityCollections, communityMatches, type CommunityCollection } from '@/lib/communityCollections'
import type { CommunityDirectoryEntry } from '@/lib/creatorCommunityDirectory'
import styles from './CommunityDirectory.module.css'
import { CommunityCover } from './CommunityCover'
import { Button } from '@/components/ui/button'
import { SiteInput } from '@/components/ui/SiteInput'
import { SiteSelect } from '@/components/ui/SiteSelect'
import { Pressable } from '@/components/ui/Pressable'

export function CommunityDirectory({ groups, joinedIds, userId, invitations, variant = 'directory', headingLevel = 2 }: { variant?: 'directory' | 'storefront'; headingLevel?: 2 | 3; groups: CommunityDirectoryEntry[]; joinedIds: string[]; userId: string | null; invitations: CommunityDirectoryEntry[] }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const [search, setSearch] = useState(''), [access, setAccess] = useState('all'), [sport, setSport] = useState('all')
  const joined = useMemo(() => new Set(joinedIds), [joinedIds])
  const collections = useMemo(() => communityCollections(groups, joinedIds, userId, invitations), [groups, joinedIds, userId, invitations])
  const [view, setView] = useState<'yours' | 'discover'>(() => collections.some(item => item.joined) ? 'yours' : 'discover')
  const yours = collections.filter(item => item.joined), discover = collections.filter(item => !item.joined && item.spaces.some(group => group.is_public || group.access_type === 'paid'))
  const filtered = (view === 'yours' ? yours : discover).filter(item => item.spaces.some(group => communityMatches(group, search, access, sport)))
  const filtering = Boolean(search.trim()) || access !== 'all' || sport !== 'all'
  function clearFilters() { setSearch(''); setAccess('all'); setSport('all') }
  const href = (group: CommunityDirectoryEntry) => group.access_type === 'paid' && !joined.has(group.id) && group.owner_id !== userId && group.creator_product_id && !group.invitationId ? `/creators/offers/${group.creator_product_id}` : `/groups/${group.slug}`
  const accessLabel = (group: CommunityDirectoryEntry) => group.invitationId ? 'View invitation' : group.owner_id === userId || joined.has(group.id) ? 'Open community' : group.access_type === 'paid' ? group.price == null ? 'View membership' : `$${group.price.toFixed(2)} / ${group.billing_period_days || 30} days` : 'Join free'
  const card = (collection: CommunityCollection) => {
    const group = collection.spaces.find(item => communityMatches(item, search, access, sport)) ?? collection.primary
    const member = group.owner_id === userId || joined.has(group.id)
    return <article key={collection.id} className={styles.card} data-community-owner={collection.id}>
      <div className={styles.cover}><CommunityCover banner={group.banner_url} avatar={group.avatar_url}/></div>
      <div className={styles.cardBody}>
        <div className={styles.avatar}><SafeImage src={group.avatar_url} alt="" fallback={group.emoji || <Users size={23} />} /></div>
        {member && <span className={styles.member}><Check size={12} />{group.owner_id === userId ? 'Your community' : 'Joined'}</span>}
        <Heading className={styles.title}><Link href={href(group)}>{group.name}</Link></Heading>
        {group.description && <p className={styles.description}>{group.description}</p>}
        <div className={styles.meta}>{group.sport && <span>{sportLogoUrl(group.sport) && <SafeImage src={sportLogoUrl(group.sport)} alt="" />}{group.sport}</span>}{collection.spaces.length === 1 && <span><Users size={13} />{group.member_count ?? 0} {(group.member_count ?? 0) === 1 ? 'member' : 'members'}</span>}{group.access_type === 'paid' && <span><LockKeyhole size={12} />Membership</span>}</div>
        <div className={styles.actions}><Link href={href(group)}>{accessLabel(group)}<ArrowRight size={15} /></Link>{member && <Link className={styles.chat} href={`/groups/${group.slug}?view=chat`} aria-label={`Open ${group.name} chat`}><MessageCircle size={17} /></Link>}</div>
        {collection.spaces.length > 1 && <details className={styles.spaces}><summary>{collection.spaces.length} spaces<ChevronDown size={15} /></summary><nav aria-label={`${group.name} memberships and spaces`}>{collection.spaces.map(space => <Link key={space.id} href={href(space)}><span><strong>{space.name}</strong><small>{space.invitationId ? 'Invitation pending' : space.access_type === 'paid' ? 'Member access' : space.is_public ? 'Free community' : 'Private community'}</small></span><span>{joined.has(space.id) || space.owner_id === userId ? <Check size={14} /> : <ArrowRight size={14} />}</span></Link>)}</nav></details>}
      </div>
    </article>
  }
  if (variant === 'storefront') return <div className={styles.grid}>{collections.map(card)}</div>
  return <div className={styles.directory}>
    <div className={styles.toolbar}>
      <div className={styles.tabs} role="group" aria-label="Community lists">{(['yours', 'discover'] as const).map(item => <Button variant="ghost" type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)}>{item === 'yours' ? 'Your communities' : 'Discover'}<span>{item === 'yours' ? yours.length : discover.length}</span></Button>)}</div>
      <div className={styles.searchControl}><SiteInput type="search" aria-label="Find communities" placeholder="Find a community" autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} leftIcon={<Search size={17} aria-hidden="true" />} /></div>
      <div className={styles.filterControl}><SiteSelect aria-label="Community access" value={access} onValueChange={setAccess} options={[{ value: 'all', label: 'Free & paid' }, { value: 'free', label: 'Free' }, { value: 'paid', label: 'Paid' }]} /></div>
      <div className={styles.filterControl}><SiteSelect aria-label="Community sport" branding="sport" value={sport} onValueChange={setSport} options={[{ value: 'all', label: 'All sports' }, ...[...new Set(groups.map(group => group.sport?.toUpperCase()).filter((value): value is string => !!value))].sort().map(value => ({ value, label: value }))]} /></div>
    </div>
    <div className={styles.results} data-filtering={filtering}><p role="status">{filtered.length} {filtered.length === 1 ? 'community' : 'communities'}{filtering ? filtered.length === 1 ? ' matches your filters' : ' match your filters' : ''}</p>{filtering && filtered.length > 0 && <Pressable type="button" onClick={clearFilters}>Clear filters</Pressable>}</div>
    <section aria-label={view === 'yours' ? 'Your communities' : 'Discover communities'}><div className={styles.grid}>{filtered.map(card)}</div>{!filtered.length && <div className={styles.empty}><Users size={26} /><h2>{filtering ? 'No communities match' : view === 'yours' ? 'Your communities live here' : 'Find your next community'}</h2><p>{filtering ? 'Try another search or clear your filters.' : view === 'yours' ? userId ? 'Join a creator for their posts, picks and member chat.' : 'Create a free account to keep the communities you join in one place.' : 'Explore creators and their memberships.'}</p>{filtering ? <Pressable type="button" onClick={clearFilters}>Clear filters</Pressable> : view === 'yours' ? <>{!userId && <Link href="/auth/register?next=%2Fgroups">Create free account</Link>}<Pressable type="button" onClick={() => setView('discover')}>Discover communities</Pressable></> : <Link href="/creators">Explore creators<ArrowRight size={15} /></Link>}</div>}</section>
  </div>
}
