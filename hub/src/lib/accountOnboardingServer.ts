import 'server-only'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { favoritePlayerKey, favoritePlayerSport, favoriteUpdates, normalizeFavoritePlayers, normalizeFavoriteTeams, resolveFavoriteTeam } from '@/lib/sportFavorites'
import { getFavoriteCatalog } from '@/lib/favoriteCatalog'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { safeApiError } from '@/lib/safeApiError'
import { SPORTSBOOKS } from './sportsbooks'
import { readResearchPreferences } from './researchPreferencesServer'

const ALLOWED_SPORTS = new Set(['MLB', 'NFL', 'NBA', 'NHL', 'Soccer', 'MMA', 'Tennis', 'Golf'])
const ALLOWED_CONTENT = new Set(['research', 'picks', 'live-games', 'community', 'creators', 'results'])
const ALLOWED_MARKETS = new Set(['moneyline', 'player-props', 'milestones', 'first-score', 'live', 'matrices'])
const ALERT_KEYS = ['lineup_confirmed', 'new_pick', 'pick_result', 'dm'] as const

function boundedStrings(value: unknown, allowed: Set<string> | null, maxItems: number, maxLength = 40) {
  if (!Array.isArray(value)) return []
  return [...new Set(value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(item => item.length > 0 && item.length <= maxLength && (!allowed || allowed.has(item))))]
    .slice(0, maxItems)
}

function safeImageUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.href.length <= 2048 ? url.href : null
  } catch {
    return null
  }
}

export async function saveAccountOnboarding(request: Request, userId: string) {
  let body: Record<string, unknown>
  try {
    body = await request.json() as Record<string, unknown>
    if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error('Invalid body')
  } catch {
    return NextResponse.json({ error: 'Account setup details were invalid.' }, { status: 400 })
  }

  const displayName = typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 60) : ''
  const bio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 280) : ''
  const sports = boundedStrings(body.sports, ALLOWED_SPORTS, 8)
  const contentMix = boundedStrings(body.contentMix, ALLOWED_CONTENT, 6)
  const marketFocus = boundedStrings(body.marketFocus, ALLOWED_MARKETS, 6)
  const allowedBooks=new Set<string>(SPORTSBOOKS.map(book=>book.key))
  const books=body.books===undefined?null:boundedStrings(body.books,allowedBooks,SPORTSBOOKS.length)
  if(body.books!==undefined&&(!Array.isArray(body.books)||body.books.length>SPORTSBOOKS.length||body.books.some(book=>typeof book!=='string'||!allowedBooks.has(book))))return NextResponse.json({error:'Choose supported sportsbooks.'},{status:400})
  const requestedAlerts = body.alerts && typeof body.alerts === 'object' ? body.alerts as Record<string, unknown> : {}

  const admin = createAdminClient()
  const { data: profile, error: profileError } = await admin
    .from('users')
    .select('id, account_type, tier, discord_advanced_claimed, admin_granted_tier, favorite_teams, favorite_players, favorite_sports, notification_settings, interest_settings')
    .eq('id', userId)
    .maybeSingle()

  if (profileError) return safeApiError('account-onboarding-profile', profileError, 'We could not load your account setup.')
  if (!profile) {
    return NextResponse.json({ error: 'Your account profile is not ready yet. Refresh and try again.', code: 'PROFILE_NOT_READY' }, { status: 409 })
  }

  if (MLB_HIBERNATING && profile.account_type !== 'admin') {
    // Hidden MLB favorites remain stored unchanged when a member updates other
    // sports. Resolve legacy bare team abbreviations using the same catalog and
    // prior sport preferences as the favorites editor; never infer from names.
    const catalog = await getFavoriteCatalog(true).catch(() => null)
    if (!catalog) return NextResponse.json({ error: 'Teams could not be loaded.' }, { status: 503 })
    const oldSports = boundedStrings(profile.favorite_sports, ALLOWED_SPORTS, 8)
    const oldTeams = normalizeFavoriteTeams(profile.favorite_teams)
    const oldPlayers = normalizeFavoritePlayers(profile.favorite_players)
    const teamIsMlb = (key: string) => resolveFavoriteTeam(key, catalog, oldSports)?.sport === 'mlb' || key.startsWith('MLB:')
    const hiddenTeams = oldTeams.filter(teamIsMlb)
    const hiddenPlayers = oldPlayers.filter(player => favoritePlayerSport(player) === 'mlb')
    const requestedTeams = normalizeFavoriteTeams(body.teams ?? [])
    const requestedPlayers = normalizeFavoritePlayers(body.favoritePlayers ?? [])
    if (sports.includes('MLB') && !oldSports.includes('MLB')
      || requestedTeams.some(key => teamIsMlb(key) && !hiddenTeams.includes(key))
      || requestedPlayers.some(player => favoritePlayerSport(player) === 'mlb' && !hiddenPlayers.some(previous => favoritePlayerKey(previous) === favoritePlayerKey(player)))) {
      return NextResponse.json({ error: 'That sport is unavailable.' }, { status: 403 })
    }
    body.teams = [...requestedTeams.filter(key => !teamIsMlb(key)), ...hiddenTeams]
    body.favoritePlayers = [...hiddenPlayers, ...requestedPlayers.filter(player => favoritePlayerSport(player) !== 'mlb')]
    if (oldSports.includes('MLB') && !sports.includes('MLB')) sports.push('MLB')
  }

  const alerts = { ...((profile.notification_settings as Record<string, boolean> | null) ?? {}) }
  for (const key of ALERT_KEYS) {
    if (typeof requestedAlerts[key] === 'boolean') alerts[key] = requestedAlerts[key] as boolean
  }

  const interests = (profile.interest_settings as Record<string, unknown> | null) ?? {}
  if(books){
    const existing=await readResearchPreferences(userId)
    if(!existing.available)return NextResponse.json({error:'Sportsbook preferences could not be loaded. Try again.'},{status:503})
    const preferences={...existing.preferences,books,primaryBook:books.includes(existing.preferences.primaryBook??'')?existing.preferences.primaryBook:books[0]??null}
    const saved=await admin.rpc('save_member_research_preferences',{p_user_id:userId,p_preferences:preferences,p_expected:existing.preferences})
    if(saved.error)return safeApiError('onboarding-sportsbooks-save',saved.error,'Sportsbook preferences could not be saved.')
    if(saved.data!==true)return NextResponse.json({error:'Sportsbook preferences changed. Reload and try again.'},{status:409})
  }
  const { error: updateError } = await admin.from('users').update({
    display_name: displayName || undefined,
    bio: bio || undefined,
    ...(books?{sportsbooks:books}:{}),
    avatar_url: safeImageUrl(body.avatarUrl) || undefined,
    banner_url: safeImageUrl(body.bannerUrl) || undefined,
    ...favoriteUpdates({ teams: body.teams ?? [], players: body.favoritePlayers ?? [] }, profile, true),
    favorite_sports: sports,
    interest_settings: { ...interests, content_mix: contentMix, market_focus: marketFocus, discovery_mode: interests.discovery_mode ?? 'balanced' },
    is_private: body.isPrivate === true,
    hide_win_rate: body.hideWinRate === true,
    notification_settings: alerts,
    onboarding_completed_at: new Date().toISOString(),
  }).eq('id', userId)

  if (updateError) return safeApiError('account-onboarding-save', updateError, 'We could not save your profile.')
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } })
}
