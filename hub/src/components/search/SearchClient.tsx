'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { Search, TrendingUp, Users, Zap, Hash, Activity, BadgeCheck, LayoutGrid, ArrowRight, Bookmark, BookmarkCheck, Clock3, X } from 'lucide-react'
import { PlayerAvatar, TeamLogo } from '@/components/sports/PlayerAvatar'
import { mlbHeadshot, mlbTeamLogo } from '@slipsurge/core/mlb-api'
import { UserBadges } from '@/components/social/UserBadges'
import { sportLogoUrl } from '@/lib/sportLogos'
import { TeamMark } from '@/components/sports/TeamMark'
import { NflTeamLogo } from '@/components/shared/NflTeamLogo'
import { getBlockedEitherWayIds } from '@/lib/blocks'
import { MemberAvatar } from '@/components/social/MemberAvatar'
import { ProductHero, ProductPageShell } from '@/components/product/ProductPage'
import { SafeImage } from '@/components/ui/SafeImage'
import { LinkifiedText } from '@/components/social/LinkifiedText'
import { useAuth } from '@/context/AuthContext'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { fetchVisiblePickRecords } from '@/lib/visiblePickRecords'
import type { NbaSearchPlayer, NbaSearchTeam } from '@/lib/nbaEntities'
import { useNflAccess } from '@/lib/useNflAccess'
import { hasNbaAccess } from '@/lib/nbaAccessPolicy'
import { navigationMatches } from '@/components/layout/navigationSearch'
import { researchNavigationHref } from '@/components/layout/researchNavigation'

type SearchTab = 'all' | 'users' | 'posts' | 'picks' | 'community' | 'mlb' | 'nfl' | 'nba'

const TRENDING_TAGS = ['OverUnder', 'NFL2026', 'Props', 'Parlays', 'NBA']
const RECENT_SEARCHES_KEY = 'slipsurge:recent-searches'

type MlbPlayerResult = { mlbId: number; name: string; position: string | null; teamId: number | null; teamName: string | null; gamePk: number | null; isProbableStarter: boolean }
type MlbTeamResult = { id: number; abbr: string; name: string; shortName: string; gamePk: number | null }
type NflPlayerResult = { gsis_id: string; display_name: string; position: string | null; latest_team: string | null; headshot: string | null; team_logo_espn: string | null }
type NflTeamResult = { team_abbr: string; team_name: string; team_nick: string | null; team_logo_espn: string | null }
type CommunityResult = { id: string; slug: string; name: string; description: string | null; avatar_url: string | null; emoji: string | null; count: number }
type SavedSearch = { id: string; query: string; result_tab: SearchTab; last_used_at: string }

export function SearchClient() {
  const { user: activeUser, profile, loading: authLoading, authUnavailable } = useAuth()
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const { allowed: nflAccess } = useNflAccess()
  const activeUserId = activeUser?.id ?? null
  // The topbar's search box links here with ?q= already filled in — read
  // it once on mount so landing here doesn't mean retyping what you just
  // typed. Still just an initial value, not a live sync back to the URL
  // (no need — this page owns the query from here on).
  const searchParams = useSearchParams()
  const router = useRouter()
  const [q, setQ] = useState(() => searchParams.get('q') ?? '')
  const [tab, setTab] = useState<SearchTab>('all')
  const [users, setUsers] = useState<any[]>([])
  const [posts, setPosts] = useState<any[]>([])
  const [players, setPlayers] = useState<MlbPlayerResult[]>([])
  const [teams, setTeams] = useState<MlbTeamResult[]>([])
  const [mlbDate, setMlbDate] = useState<string | null>(null)
  const [nflPlayers, setNflPlayers] = useState<NflPlayerResult[]>([])
  const [nflTeams, setNflTeams] = useState<NflTeamResult[]>([])
  const [nbaPlayers, setNbaPlayers] = useState<NbaSearchPlayer[]>([])
  const [nbaTeams, setNbaTeams] = useState<NbaSearchTeam[]>([])
  const [nbaAllowed, setNbaAllowed] = useState(false)
  const [nbaError, setNbaError] = useState('')
  const [groups, setGroups] = useState<CommunityResult[]>([])
  const [channels, setChannels] = useState<CommunityResult[]>([])
  const [loading, setLoading] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([])
  const currentUserId = activeUserId
  const [savingSearch, setSavingSearch] = useState(false)
  const [saveError, setSaveError] = useState('')
  const supabase = useMemo(() => createClient(), [])
  const searchRunRef = useRef(0)
  // Fetched once on mount rather than inside doSearch (which fires on every
  // debounced keystroke) — read via the ref so the memoized callback always
  // sees the latest value without needing blockedIds in its dependency array.
  const [blockState, setBlockState] = useState<{ owner: string | null; ids: string[] | null }>({ owner: null, ids: null })
  const currentBlockIds = !authLoading && !authUnavailable && blockState.owner === activeUserId ? blockState.ids : null
  const [blockLookupFailed, setBlockLookupFailed] = useState(false)
  const [socialResultOwner, setSocialResultOwner] = useState<string | null>(null)
  const [socialResultGeneration, setSocialResultGeneration] = useState(0)
  const accountContext = `${activeUserId ?? ''}:${authLoading}:${authUnavailable}`
  const [observedAccountContext, setObservedAccountContext] = useState(accountContext)
  const [accountGeneration, setAccountGeneration] = useState(0)
  if (observedAccountContext !== accountContext) {
    setObservedAccountContext(accountContext); setAccountGeneration(value => value + 1)
    setBlockState({ owner: activeUserId, ids: null }); setUsers([]); setPosts([])
    setSavedSearches([]); setNbaAllowed(false); setBlockLookupFailed(false)
  }
  useEffect(() => {
    let cancelled = false
    try {
      const saved = JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_KEY) ?? '[]')
      if (Array.isArray(saved)) {
        const next = saved.filter(value => typeof value === 'string').slice(0, 6)
        queueMicrotask(() => { if (!cancelled) setRecentSearches(next) })
      }
    } catch {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY)
    }
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (authLoading || authUnavailable) return () => { cancelled = true }
    if (!activeUserId) {
      queueMicrotask(() => { if (!cancelled) { setBlockState({ owner: null, ids: [] }); setBlockLookupFailed(false); setNbaAllowed(false); setSavedSearches([]) } })
      return () => { cancelled = true }
    }
    const controller = new AbortController()
    void fetch('/api/account/nba-access', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then(response => response.ok ? response.json() : { allowed: false })
      .then(data => { if (!cancelled) setNbaAllowed(data.allowed === true) })
      .catch(() => { if (!cancelled) setNbaAllowed(false) })
    getBlockedEitherWayIds(supabase, activeUserId).then(ids => { if (!cancelled) { setBlockState({ owner: activeUserId, ids }); setBlockLookupFailed(false) } }).catch(() => { if (!cancelled) { setBlockState({ owner: activeUserId, ids: null }); setBlockLookupFailed(true) } })
    supabase.from('saved_searches').select('id,query,result_tab,last_used_at').eq('user_id', activeUserId).order('last_used_at', { ascending: false }).limit(12)
      .then(({ data }) => { if (!cancelled) setSavedSearches((data ?? []) as SavedSearch[]) })
    return () => { cancelled = true; controller.abort() }
  }, [supabase, activeUserId, authLoading, authUnavailable])

  const doSearch = useCallback(async (query: string) => {
    const runId = ++searchRunRef.current
    if (!query.trim()) { setUsers([]); setPosts([]); setPlayers([]); setTeams([]); setNflPlayers([]); setNflTeams([]); setNbaPlayers([]); setNbaTeams([]); setNbaError(''); setGroups([]); setChannels([]); setLoading(false); return }
    setLoading(true)
    const filterQuery = query.replace(/[,%()]/g, ' ').trim().slice(0, 64)

    const postCols = 'id, content, post_type, pick_data, sport, created_at, author_id, author:users!posts_author_id_fkey(username, display_name, avatar_url,avatar_ring_style,avatar_ring_color)'
    const [{ data: u }, { data: byContent }, { data: recentPicks }, { data: groupRows }, { data: channelRows }, sportsData, nflData, nbaData] = await Promise.all([
      currentBlockIds !== null ? supabase.from('users')
        .select('id, username, display_name, avatar_url, avatar_ring_style, avatar_ring_color, is_verified, account_type, follower_count')
        .or(`username.ilike.%${filterQuery}%,display_name.ilike.%${filterQuery}%`)
        .limit(8) : Promise.resolve({ data: [] }),
      // Plain ilike, not full-text search — a partial/mid-word type-ahead
      // like "mach" finding "Machado" matches how people actually use a
      // search box better than websearch_to_tsquery's whole-word stemming.
      currentBlockIds !== null ? supabase.from('posts').select(postCols)
        .ilike('content', `%${filterQuery}%`)
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(15) : Promise.resolve({ data: [] }),
      // A player's name usually only lives inside pick_data — the
      // top-level player_name for a single pick, nested inside legs[] for
      // a parlay — not the caption, so content-only search was silently
      // missing every pick post where nobody happened to also type the
      // player's name into their own caption. PostgREST's or=() logic tree
      // doesn't accept a `column::type` cast (confirmed live — it 400s
      // with PGRST100, which the old code silently swallowed since only
      // `data` was destructured, never `error`), so this can't be one
      // query; fetch a bounded recent window of picks/parlays and match
      // the whole pick_data blob client-side instead, then merge+dedupe
      // with the content matches above.
      currentBlockIds !== null ? supabase.from('posts').select(postCols)
        .in('post_type', ['pick', 'parlay'])
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })
        .limit(150) : Promise.resolve({ data: [] }),
      supabase.from('groups').select('id,slug,name,description,avatar_url,emoji,member_count').eq('is_public', true).or(`name.ilike.%${filterQuery}%,description.ilike.%${filterQuery}%`).order('member_count', { ascending: false }).limit(8),
      supabase.from('channels').select('id,slug,name,description,icon,member_count').or(`name.ilike.%${filterQuery}%,description.ilike.%${filterQuery}%`).order('member_count', { ascending: false }).limit(8),
      mlbAccess ? fetch(`/api/search/sports?q=${encodeURIComponent(query)}`).then(r => r.ok ? r.json() : { players: [], teams: [] }).catch(() => ({ players: [], teams: [] })) : Promise.resolve({ players: [], teams: [] }),
      fetch(`/api/search/nfl?q=${encodeURIComponent(query)}`).then(r => r.ok ? r.json() : { players: [], teams: [] }).catch(() => ({ players: [], teams: [] })),
      nbaAllowed ? fetch(`/api/search/nba?q=${encodeURIComponent(query)}`).then(r => r.ok ? r.json() : { players: [], teams: [], error: 'NBA search is temporarily unavailable.' }).catch(() => ({ players: [], teams: [], error: 'NBA search is temporarily unavailable.' })) : Promise.resolve({ players: [], teams: [] }),
    ])

    const q = query.toLowerCase()
    const byPickData = (recentPicks ?? []).filter((post: any) => JSON.stringify(post.pick_data ?? {}).toLowerCase().includes(q))
    const seen = new Set<string>()
    const blockedSet = new Set(currentBlockIds ?? [])
    const p = [...(byContent ?? []), ...byPickData]
      .filter(post => (seen.has(post.id) ? false : (seen.add(post.id), true)))
      .filter((post: any) => !blockedSet.has(post.author?.id) && !blockedSet.has(post.author_id))
      .filter(post => mlbAccess || post.sport?.toUpperCase() !== 'MLB')
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .slice(0, 15)

    if (runId !== searchRunRef.current) return
    const userRows = currentBlockIds ? (u ?? []).filter((r: any) => !blockedSet.has(r.id)) : []
    const recordBatch = await fetchVisiblePickRecords(supabase, userRows.flatMap(row => typeof row.id === 'string' ? [row.id] : []))
    if (runId !== searchRunRef.current) return
    setSocialResultOwner(activeUserId)
    setSocialResultGeneration(accountGeneration)
    setUsers(userRows.map(row => ({ ...row, pick_record: typeof row.id === 'string' ? recordBatch.records.get(row.id.toLowerCase()) ?? null : null })))
    setPosts(currentBlockIds ? p : [])
    setPlayers(sportsData.players ?? [])
    setTeams(sportsData.teams ?? [])
    setMlbDate(sportsData.date ?? null)
    setNflPlayers(nflData.players ?? [])
    setNflTeams(nflData.teams ?? [])
    setNbaPlayers(nbaData.players ?? [])
    setNbaTeams(nbaData.teams ?? [])
    setNbaError(nbaData.error ?? '')
    setGroups((groupRows ?? []).map(group => ({ ...group, count: group.member_count ?? 0 })))
    setChannels((channelRows ?? []).map(channel => ({ id: channel.id, slug: channel.slug, name: channel.name, description: channel.description, avatar_url: null, emoji: channel.icon || '#', count: channel.member_count ?? 0 })))
    setLoading(false)
  }, [supabase, nbaAllowed, mlbAccess, currentBlockIds, activeUserId, accountGeneration])

  useEffect(() => {
    const t = setTimeout(() => doSearch(q), 300)
    return () => clearTimeout(t)
  }, [q, doSearch])

  function rememberSearch(value: string) {
    const normalized = value.trim()
    if (!normalized) return
    setRecentSearches(current => {
      const next = [normalized, ...current.filter(item => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 6)
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
      return next
    })
  }

  function clearRecentSearches() {
    setRecentSearches([])
    window.localStorage.removeItem(RECENT_SEARCHES_KEY)
  }

  async function saveSearch() {
    const query = q.trim().slice(0, 64)
    if (!query || !currentUserId || savingSearch) return
    setSavingSearch(true); setSaveError('')
    const lastUsedAt = new Date().toISOString()
    const { data, error } = await supabase.from('saved_searches').upsert({
      user_id: currentUserId,
      query,
      query_key: query.toLocaleLowerCase(),
      result_tab: tab,
      last_used_at: lastUsedAt,
    }, { onConflict: 'user_id,query_key,result_tab' }).select('id,query,result_tab,last_used_at').single()
    setSavingSearch(false)
    if (error || !data) { setSaveError('Search not saved. Try again.'); return }
    setSavedSearches(current => [data as SavedSearch, ...current.filter(item => item.id !== data.id)].slice(0, 12))
  }

  async function removeSavedSearch(id: string) {
    const previous = savedSearches
    setSavedSearches(current => current.filter(item => item.id !== id))
    const { error } = await supabase.from('saved_searches').delete().eq('id', id).eq('user_id', currentUserId)
    if (error) { setSavedSearches(previous); setSaveError('Saved search not removed. Try again.') }
  }

  async function openSavedSearch(saved: SavedSearch) {
    setQ(saved.query); setTab((saved.result_tab === 'nba' && !nbaAllowed) || (saved.result_tab === 'mlb' && !mlbAccess) ? 'all' : saved.result_tab)
    const lastUsedAt = new Date().toISOString()
    setSavedSearches(current => current.map(item => item.id === saved.id ? { ...item, last_used_at: lastUsedAt } : item).sort((a, b) => b.last_used_at.localeCompare(a.last_used_at)))
    await supabase.from('saved_searches').update({ last_used_at: lastUsedAt }).eq('id', saved.id).eq('user_id', currentUserId)
  }

  // Picks used to only match post_type === 'pick', silently excluding
  // parlays — same bug already found/fixed on /feed and /picks.
  const canShowSocial = currentBlockIds !== null && socialResultOwner === activeUserId && socialResultGeneration === accountGeneration
  const activeBlocked = new Set(currentBlockIds ?? [])
  const visibleUsers = canShowSocial ? users.filter(user => !activeBlocked.has(user.id)) : []
  const visiblePosts = canShowSocial ? posts.filter(post => !activeBlocked.has(post.author_id) && (mlbAccess || post.sport?.toUpperCase() !== 'MLB')) : []
  const picks = visiblePosts.filter(p => p.post_type === 'pick' || p.post_type === 'parlay')
  const navigationResults = navigationMatches(q, { mlb: mlbAccess, nfl: nflAccess }, Infinity)
  const hasResults = navigationResults.length > 0 || visibleUsers.length > 0 || visiblePosts.length > 0 || mlbAccess && (players.length > 0 || teams.length > 0) || nflPlayers.length > 0 || nflTeams.length > 0 || nbaAllowed && (nbaPlayers.length > 0 || nbaTeams.length > 0) || groups.length > 0 || channels.length > 0
  const showUsers = tab === 'all' || tab === 'users'
  const showPosts = tab === 'all' || tab === 'posts'
  const showPicks = tab === 'picks'
  const showMlb = mlbAccess && (tab === 'all' || tab === 'mlb')
  const showNfl = tab === 'all' || tab === 'nfl'
  const showNba = nbaAllowed && (tab === 'all' || tab === 'nba')
  const showCommunity = tab === 'all' || tab === 'community'

  return (
    <ProductPageShell narrow>
      <ProductHero icon={<Search size={21} />} eyebrow="Discover" title="Search SlipSurge" description="Players, teams, members, posts, and picks in one search." />
      {/* Search input */}
      <div className="relative mb-6">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-3)]" />
        <input
          autoFocus
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') rememberSearch(q) }}
          onBlur={() => rememberSearch(q)}
          aria-label="Search SlipSurge"
          aria-busy={loading}
          placeholder="Search players, people, tools…"
          className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl pl-10 pr-24 py-3 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)] focus:ring-1 ring-green-500/20 transition-all"
        />
        {currentUserId && q.trim() ? <Pressable type="button" className="ss-search-save" aria-label="Save search" disabled={savingSearch} onClick={saveSearch}>{savingSearch || loading ? <span aria-label={savingSearch ? 'Saving search' : 'Searching'} role="status" className="h-3.5 w-3.5 rounded-full border-2 border-[var(--border-2)] border-t-green-400 animate-spin"/> : savedSearches.some(item => item.query.toLowerCase() === q.trim().toLowerCase() && item.result_tab === tab) ? <BookmarkCheck size={14}/> : <Bookmark size={14}/>}<span>Save</span></Pressable> : loading ? <div aria-label="Searching" role="status" className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-[var(--border-2)] border-t-green-400 rounded-full animate-spin"/> : null}
      </div>
      {saveError && <p role="alert" className="-mt-3 mb-4 text-xs font-semibold text-[var(--red)]">{saveError}</p>}

      {!q.trim() && (
        <div className="space-y-6">
          {savedSearches.length > 0 && <section aria-labelledby="saved-searches-heading">
            <h2 id="saved-searches-heading" className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-2)]"><Bookmark size={14}/> Saved searches</h2>
            <div className="ss-saved-searches">{savedSearches.map(item => <div key={item.id}><Pressable type="button" onClick={() => void openSavedSearch(item)}><BookmarkCheck size={13}/><span><strong>{item.query}</strong><small>{item.result_tab === 'all' ? 'All results' : item.result_tab.toUpperCase()}</small></span></Pressable><Pressable type="button" aria-label={`Remove saved search ${item.query}`} onClick={() => void removeSavedSearch(item.id)}><X size={12}/></Pressable></div>)}</div>
          </section>}
          {recentSearches.length > 0 && <section aria-labelledby="recent-searches-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="recent-searches-heading" className="flex items-center gap-2 text-sm font-bold text-[var(--text-2)]"><Clock3 size={14} /> Recent</h2>
              <Pressable type="button" onClick={clearRecentSearches} className="text-xs font-bold text-[var(--text-3)] transition hover:text-[var(--text-1)]">Clear</Pressable>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map(item => <span key={item} className="inline-flex items-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)]">
                <Pressable type="button" onClick={() => setQ(item)} className="ss-touch-control px-3 py-1.5 text-sm text-[var(--text-2)] transition hover:text-[var(--text-1)]">{item}</Pressable>
                <Pressable type="button" aria-label={`Remove ${item} from recent searches`} onClick={() => {
                  const next = recentSearches.filter(value => value !== item)
                  setRecentSearches(next)
                  window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
                }} className="grid min-h-8 min-w-8 place-items-center border-l border-[var(--border)] text-[var(--text-3)] transition hover:text-[var(--text-1)]"><X size={12} /></Pressable>
              </span>)}
            </div>
          </section>}
          <section aria-labelledby="trending-searches-heading">
          <h2 className="text-sm font-bold text-[var(--text-2)] mb-3 flex items-center gap-2">
            <TrendingUp size={14} /> <span id="trending-searches-heading">Trending</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {TRENDING_TAGS.map(tag => (
              <Pressable key={tag} onClick={() => setQ(tag)}
                className="ss-touch-control flex items-center gap-1.5 px-3 py-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-full text-sm text-[var(--text-2)] hover:border-[color-mix(in_srgb,var(--green)_50%,transparent)] hover:text-[var(--text-1)] transition-all">
                <Hash size={12} className="text-[var(--green)]" /> {tag}
              </Pressable>
            ))}
          </div>
          </section>
        </div>
      )}

      {q.trim() && hasResults && (
        <>
          {/* Tabs */}
          <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 scrollbar-hide">
            {([['all', 'All'], ...(mlbAccess ? [['mlb', 'MLB']] : []), ['nfl', 'NFL'], ...(nbaAllowed ? [['nba', 'NBA']] : []), ['community', 'Community'], ['users', 'Users'], ['posts', 'Posts'], ['picks', 'Picks']] as [SearchTab, string][]).map(([k, l]) => (
              <Pressable key={k} onClick={() => setTab(k)}
                className={`min-w-16 flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-all ${tab === k ? 'bg-[var(--surface-2)] text-[var(--text-1)]' : 'text-[var(--text-3)] hover:text-[var(--text-2)]'}`}>
                {l}
              </Pressable>
            ))}
          </div>

          {tab === 'all' && navigationResults.length > 0 && <section className="ss-search-pages" aria-label="Pages and tools"><h2>Pages & tools</h2><div>{navigationResults.map(item => <Link key={item.href} href={researchNavigationHref(item.href, '/search', searchParams, hasNbaAccess(profile))}><span className="ss-topbar-destination-icon">{item.sport && sportLogoUrl(item.sport) ? <SafeImage src={sportLogoUrl(item.sport)} alt="" width={24} height={24}/> : <item.icon size={18}/>}</span><span>{item.shortLabel ?? item.label}{item.sport && <small>{item.sport.toUpperCase()}</small>}</span><ArrowRight size={15}/></Link>)}</div></section>}
          {/* MLB players & teams */}
          {showMlb && (players.length > 0 || teams.length > 0) && (
            <div className="mb-6">
              <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-3)] uppercase tracking-wider mb-3">
                <Activity size={12} /> MLB
              </h3>
              <div className="space-y-2">
                {teams.map(t => (
                  <Link key={t.abbr} href={t.gamePk ? `/sports/mlb/${t.gamePk}` : '/sports'}
                    className="ss-search-result flex items-center gap-3 p-3">
                    <TeamLogo logo={mlbTeamLogo(t.id)} name={t.abbr} size={40} />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[var(--text-1)] text-sm truncate">{t.name}</p>
                      <p className="text-xs text-[var(--text-3)]">{t.gamePk ? 'Playing today · tap for live game' : 'Team'}</p>
                    </div>
                    {t.gamePk && (
                      <span className="text-[12px] font-semibold text-[var(--red)] bg-[color-mix(in_srgb,var(--red)_10%,transparent)] px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--red-fill)] animate-pulse" /> LIVE
                      </span>
                    )}
                  </Link>
                ))}
                {players.map(p => (
                  <div key={p.mlbId} className="ss-search-result flex items-center gap-3 p-3">
                    <Link href={`/players/${p.mlbId}`} className="flex items-center gap-3 flex-1 min-w-0">
                      <PlayerAvatar
                        headshot={mlbHeadshot(p.mlbId)}
                        teamLogo={p.teamId ? mlbTeamLogo(p.teamId) : null}
                        name={p.name}
                        size={44}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-[var(--text-1)] text-sm truncate">{p.name}</p>
                        <p className="text-xs text-[var(--text-3)] truncate">
                          {p.position && <span>{p.position}</span>}
                          {p.position && p.teamName && <span> · </span>}
                          {p.teamName}
                        </p>
                      </div>
                    </Link>
                    <div className="flex gap-1.5 shrink-0">
                      <Link href={`/dugout?highlight=${p.mlbId}`}
                        className="text-[12px] font-bold border border-[var(--border-2)] text-[var(--text-2)] hover:bg-[var(--surface-2)] px-2.5 py-1.5 rounded-lg transition-colors">
                        Dugout
                      </Link>
                      {/* Only shown when this exact player is a probable
                          starter today — Pitcher Report is built around one
                          specific starting pitcher's own matchup, so it has
                          nothing real to show for a reliever or position
                          player, and linking there for every "P" result
                          regardless would just land on an empty state. */}
                      {p.isProbableStarter && (
                        <Link href={`/pitcher-report?date=${mlbDate ?? ''}&pitcherId=${p.mlbId}`}
                          className="text-[12px] font-bold border border-[var(--border-2)] text-[var(--text-2)] hover:bg-[var(--surface-2)] px-2.5 py-1.5 rounded-lg transition-colors">
                          Pitcher Report
                        </Link>
                      )}
                      {p.gamePk && (
                        <Link href={`/sports/mlb/${p.gamePk}`}
                          className="text-[12px] font-bold bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] text-[var(--accent-fg)] px-2.5 py-1.5 rounded-lg transition-colors">
                          Live
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showCommunity && (groups.length > 0 || channels.length > 0) && (
            <div className="mb-6">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-3)]"><LayoutGrid size={12}/> Community</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {groups.map(group => <CommunitySearchResult key={`group-${group.id}`} href={`/groups/${group.slug}`} item={group} label={`${group.count} members`} />)}
                {channels.map(channel => <CommunitySearchResult key={`channel-${channel.id}`} href={`/channels/${channel.slug}`} item={channel} label={`${channel.count} members`} />)}
              </div>
            </div>
          )}

          {/* NFL players & teams */}
          {showNfl && (nflPlayers.length > 0 || nflTeams.length > 0) && (
            <div className="mb-6">
              <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-3)] uppercase tracking-wider mb-3">
                🏈 NFL
              </h3>
              <div className="space-y-2">
                {nflTeams.map(t => (
                  <Link key={t.team_abbr} href={`/nfl/teams/${t.team_abbr}`}
                    className="ss-search-result flex items-center gap-3 p-3">
                    {t.team_logo_espn ? (
                      <SafeImage src={t.team_logo_espn} alt={t.team_abbr} className="h-10 w-10 shrink-0 object-contain" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[var(--surface-2)] shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[var(--text-1)] text-sm truncate">{t.team_name}</p>
                      <p className="text-xs text-[var(--text-3)]">Team</p>
                    </div>
                  </Link>
                ))}
                {nflPlayers.map(p => (
                  <Link key={p.gsis_id} href={`/nfl/players/${p.gsis_id}`}
                    className="ss-search-result flex items-center gap-3 p-3">
                    {p.headshot ? (
                      <SafeImage src={p.headshot} alt={p.display_name} className="h-11 w-11 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[var(--surface-2)] flex items-center justify-center text-xs text-[var(--text-3)] shrink-0">
                        {p.position || '—'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-[var(--text-1)] text-sm truncate">{p.display_name}</p>
                      <p className="text-xs text-[var(--text-3)] truncate flex items-center gap-1">
                        {p.position && <span>{p.position}</span>}
                        {p.position && p.latest_team && <span>·</span>}
                        {p.latest_team && <NflTeamLogo abbr={p.latest_team} logoUrl={p.team_logo_espn} size={14} />}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {showNba && (nbaPlayers.length > 0 || nbaTeams.length > 0) && <section className="mb-6" aria-label="NBA search results">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-2)]"><SafeImage src={sportLogoUrl('NBA')} alt="" className="h-5 w-5 object-contain"/>NBA</h3>
            <div className="space-y-2">
              {nbaTeams.map(team => <Link key={`team-${team.id}`} href={`/nba/teams/${team.id}`} className="ss-search-result flex items-center gap-3 p-3">
                <TeamLogo logo={team.logo} name={team.name} size={40}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[var(--text-1)]">{team.name}</p><p className="text-xs text-[var(--text-2)]">Team profile</p></div><ArrowRight size={16} aria-hidden="true"/>
              </Link>)}
              {nbaPlayers.map(player => <Link key={`player-${player.id}`} href={`/nba/players/${player.id}`} className="ss-search-result flex items-center gap-3 p-3">
                <PlayerAvatar sport="nba" teamAbbr={player.teamAbbr} headshot={player.headshot} teamLogo={player.teamLogo} name={player.name} size={44}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[var(--text-1)]">{player.name}</p><p className="truncate text-xs text-[var(--text-2)]">{[player.position, player.teamName].filter(Boolean).join(' · ')}</p></div><ArrowRight size={16} aria-hidden="true"/>
              </Link>)}
            </div>
          </section>}

          {/* Users */}
          {showUsers && visibleUsers.length > 0 && (
            <div className="mb-6">
              <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-3)] uppercase tracking-wider mb-3">
                <Users size={12} /> Users
              </h3>
              <div className="space-y-2">
                {visibleUsers.map((u: any) => (
                  <Link key={u.id} href={`/profile/${u.username}`}
                    className="ss-search-result flex items-center gap-3 p-3">
                    <MemberAvatar src={u.avatar_url} ringStyle={u.avatar_ring_style} ringColor={u.avatar_ring_color} name={u.display_name || u.username} size={40} tone={u.account_type === 'creator' ? 'creator' : 'default'} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[var(--text-1)] text-sm truncate">{u.display_name || u.username}</span>
                        <UserBadges userId={u.id} size={13} />
                        {u.is_verified && <BadgeCheck size={14} className="text-[var(--green)]" aria-label="Verified" />}
                        {u.account_type === 'creator' && <span className="text-[12px] font-bold text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded-full">PRO</span>}
                      </div>
                      <p className="text-xs text-[var(--text-3)]">@{u.username} · {u.follower_count ?? 0} followers</p>
                    </div>
                    {u.pick_record && (
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-[var(--green)]">{u.pick_record.wins}W</p>
                        <p className="text-xs text-[var(--text-3)]">{u.pick_record.losses}L</p>
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Posts / Picks */}
          {((showPosts && visiblePosts.length > 0) || (showPicks && picks.length > 0)) && (
            <div>
              <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-3)] uppercase tracking-wider mb-3">
                <Zap size={12} /> {showPicks ? 'Picks' : 'Posts'}
              </h3>
              <div className="space-y-2">
                {(showPicks ? picks : visiblePosts).map((p: any) => (
                  <div
                    key={p.id}
                    onClick={e => {
                      const target = e.target as HTMLElement
                      if (target.closest('a, button, input, textarea, select')) return
                      router.push(`/posts/${p.id}`)
                    }}
                    className="ss-search-result p-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <MemberAvatar src={p.author?.avatar_url} ringStyle={p.author?.avatar_ring_style} ringColor={p.author?.avatar_ring_color} name={p.author?.display_name || p.author?.username || 'Member'} size={24} />
                      <Link href={`/profile/${p.author?.username}`} className="text-xs font-bold text-[var(--text-2)] hover:text-[var(--text-1)]">
                        @{p.author?.username}
                      </Link>
                      {p.sport && (
                        sportLogoUrl(p.sport)
                          ? <SafeImage src={sportLogoUrl(p.sport)} alt={p.sport} className="h-3.5 w-3.5 shrink-0 object-contain" />
                          : <span className="text-[12px] font-bold text-[var(--blue)] bg-[color-mix(in_srgb,var(--blue)_10%,transparent)] px-1.5 py-0.5 rounded-full">{p.sport}</span>
                      )}
                      {p.post_type === 'parlay' && <span className="text-[12px] font-bold bg-yellow-400/10 text-yellow-400 px-1.5 py-0.5 rounded-full">PARLAY</span>}
                    </div>
                    <p className="text-sm text-[var(--text-1)] leading-relaxed line-clamp-2"><LinkifiedText text={p.content || ''} /></p>
                    {p.pick_data?.team && (
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <TrendingUp size={11} className="text-yellow-400" />
                        <TeamMark sport={p.sport} team={p.pick_data.team} size={16} />
                        <span className="text-[var(--text-3)]">{p.pick_data.line}</span>
                        <span className="font-mono font-bold text-[var(--text-2)]">{p.pick_data.odds}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {q.trim() && showNba && nbaError && <p role="status" className="mb-4 text-sm text-[var(--text-2)]">{nbaError}</p>}
      {q.trim() && blockLookupFailed && <p role="status" className="mb-4 text-sm text-[var(--text-2)]">Member and post results are temporarily unavailable.</p>}

      {q.trim() && !loading && !hasResults && !nbaError && !blockLookupFailed && (
        <div className="text-center py-16">
          <p className="text-3xl mb-3">🔍</p>
          <p className="text-[var(--text-2)] font-medium">No results for "{q}"</p>
          <p className="text-[var(--text-3)] text-sm mt-1">Try a different search term</p>
        </div>
      )}
    </ProductPageShell>
  )
}

function CommunitySearchResult({ href, item, label }: { href: string; item: CommunityResult; label: string }) {
  return <Link href={href} className="ss-search-result group flex min-w-0 items-center gap-3 p-3"><span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-[rgba(var(--line-rgb),0.08)] bg-[rgba(var(--contrast-rgb),0.04)] text-lg"><SafeImage src={item.avatar_url} alt="" className="h-full w-full object-cover" fallback={item.emoji || '⚡'}/></span><span className="min-w-0 flex-1"><strong className="block truncate text-sm text-[var(--text-1)]">{item.name}</strong><small className="mt-0.5 block truncate text-[12px] text-[var(--text-3)]">{item.description || label}</small><em className="mt-1 block text-[11px] font-bold not-italic text-[var(--text-3)]">{label}</em></span><ArrowRight size={14} className="shrink-0 text-[var(--text-3)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"/></Link>
}
