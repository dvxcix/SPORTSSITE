import 'server-only'
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { easternKickoff } from './browserbaseRefresh'
import { nflCaptureIsIncomplete } from './nflCaptureDispatch'
import { nflBrowserDecision, nflPublicBrowserDecision, nflPublicBrowserSlot, nflBrowserReservationKey, type NflBrowserSlot, type NflBrowserAttempt, type NflBrowserSource } from './nflBrowserCapturePolicy'

export type NflBrowserScope = { gameId: string; kickoff: number; observed: number | null }
type Scope = NflBrowserScope
type Game = {gameId:string;gameDate:string;gameTime:string|null}
type Stored = { key: string; fetched_at: string | null; payload: unknown }
export type NflBrowserReservation = {
  key: string
  fetchedAt: string
  reservationId: string
  payload: { version: 1; source: NflBrowserSource; gameId: string; slot: NflBrowserSlot; attempt: 0 | 1; reservationId: string }
}

/** Resolve the same monotonic cutoff used by NFL research before any paid
 * browser launch. A failed or ambiguous cutoff/observation is unavailable. */
export async function getNflBrowserScope(admin:SupabaseClient,source:NflBrowserSource,game:Game):Promise<Scope> {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(game.gameDate) || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(game.gameTime??'')
    || new Date(`${game.gameDate}T00:00:00Z`).toISOString().slice(0,10)!==game.gameDate) throw new Error('NFL game time unavailable')
  const scheduled=easternKickoff(game.gameDate,game.gameTime)?.getTime()
  if(scheduled===undefined||!Number.isFinite(scheduled)) throw new Error('NFL game time unavailable')
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(scheduled)).map(part=>[part.type,part.value]))
  if(`${parts.year}-${parts.month}-${parts.day}`!==game.gameDate || `${parts.hour}:${parts.minute}`!==game.gameTime?.padStart(5,'0')) throw new Error('NFL game time unavailable')
  const [clock,result]=await Promise.all([
    admin.rpc('nfl_research_kickoff',{p_game_id:game.gameId,p_kickoff:new Date(scheduled).toISOString()}).abortSignal(AbortSignal.timeout(12_000)),
    source==='fanduel'
      ? admin.from('nfl_fanduel_capture_history').select('captured_at,raw_tabs').eq('game_id',game.gameId).order('captured_at',{ascending:false}).limit(1).abortSignal(AbortSignal.timeout(12_000)).maybeSingle()
      : admin.from('nfl_pikkit_picks_current').select('captured_at,invalid_markets:snapshot->invalidMarkets').eq('game_id',game.gameId).abortSignal(AbortSignal.timeout(12_000)).maybeSingle(),
  ])
  const kickoff=typeof clock.data==='string'?Date.parse(clock.data):NaN
  if(clock.error || !Number.isFinite(kickoff) || kickoff>scheduled || result.error) throw new Error('NFL capture state unavailable')
  const entry=result.data as {captured_at?:unknown;raw_tabs?:unknown;invalid_markets?:unknown}|null
  const partialPublic=source==='public'&&entry?.invalid_markets!=null&&(!Array.isArray(entry.invalid_markets)||entry.invalid_markets.length>0)
  const value=entry && !partialPublic && (source!=='fanduel'||!nflCaptureIsIncomplete(entry.raw_tabs)) ? entry.captured_at : null
  const observed=value===null||value===undefined?null:typeof value==='string'?Date.parse(value):NaN
  if(observed!==null && !Number.isFinite(observed)) throw new Error('NFL capture observation unavailable')
  return {gameId:game.gameId,kickoff,observed}
}

/** This uses the existing service-only durable cache as an append-only launch
 * ledger, not its freshness API. A unique insert consumes an attempt while the
 * marker is retained; an uncertain insert never dispatches. Only an exact,
 * confirmed pre-create denial may remove its own marker. The shared cache
 * cleanup can eventually remove markers, so this is not a lifetime game cap. */
export async function readNflBrowserAttempts(admin: SupabaseClient, source: NflBrowserSource, scopes: readonly Scope[], now: number) {
  if (!Number.isFinite(now) || scopes.length > 40 || new Set(scopes.map(scope=>scope.gameId)).size !== scopes.length) throw new Error('Invalid NFL capture scope')
  const slots: NflBrowserSlot[] = source === 'public' ? [nflPublicBrowserSlot(now)] : ['day-before','two-hours']
  const requested = scopes.flatMap(scope => slots.flatMap(slot => ([0,1] as const).map(attempt => nflBrowserReservationKey(source,scope.gameId,slot,attempt))))
  if (!requested.length) return new Map<string, NflBrowserAttempt[]>()
  const {data,error}=await admin.from('nba_source_cache').select('key,fetched_at,payload').in('key',requested).limit(requested.length).abortSignal(AbortSignal.timeout(12_000))
  if(error || !Array.isArray(data) || data.length>requested.length) throw new Error('NFL browser reservation history unavailable')
  const unique=new Set<string>(), rows=new Map<string,NflBrowserAttempt[]>()
  for(const raw of data as Stored[]){
    if(!raw || !requested.includes(raw.key) || unique.has(raw.key) || typeof raw.fetched_at!=='string') throw new Error('Invalid NFL browser reservation')
    unique.add(raw.key)
    const payload=raw.payload as {version?:unknown;slot?:unknown;attempt?:unknown;gameId?:unknown;source?:unknown;sourceEmpty?:unknown}|null
    if(!payload || payload.version!==1 || payload.source!==source || typeof payload.gameId!=='string'
      || !slots.includes(payload.slot as NflBrowserSlot) || ![0,1].includes(Number(payload.attempt))
      || raw.key!==nflBrowserReservationKey(source,payload.gameId,payload.slot as NflBrowserSlot,payload.attempt as 0|1)) throw new Error('Invalid NFL browser reservation')
    const at=Date.parse(raw.fetched_at)
    if(!Number.isFinite(at)||at>now) throw new Error('Invalid NFL browser reservation time')
    const key=`${payload.gameId}:${payload.slot}`, items=rows.get(key)??[]
    items.push({attempt:payload.attempt as 0|1,at,sourceEmpty:source==='public' && payload.sourceEmpty===true});rows.set(key,items)
  }
  return rows
}

export async function reserveNflBrowserAttempt(admin: SupabaseClient, source: NflBrowserSource, scope: Scope, now: number): Promise<NflBrowserReservation | null> {
  const decide = source === 'public' ? nflPublicBrowserDecision : nflBrowserDecision
  const priorDecision=decide(scope.kickoff,scope.observed,[],now)
  if (!priorDecision.slot) return null
  const rows=await readNflBrowserAttempts(admin,source,[scope],now)
  const decision=decide(scope.kickoff,scope.observed,rows.get(`${scope.gameId}:${priorDecision.slot}`)??[],now)
  if(!decision.due || decision.slot===null || decision.attempt===null) return null
  return insertNflBrowserAttempt(admin, source, scope.gameId, decision.slot, decision.attempt, now)
}

/** Admin and scheduler share the same hourly launch ledger. */
export async function reserveNflPublicLateRefresh(admin: SupabaseClient, scope: Scope, now: number) {
  const remaining = scope.kickoff - now
  if (!Number.isFinite(remaining) || remaining <= 330_000 || remaining > 86_400_000) return null
  const normal=await reserveNflBrowserAttempt(admin, 'public', scope, now)
  if(normal)return normal
  const slot=nflPublicBrowserSlot(now),rows=await readNflBrowserAttempts(admin,'public',[scope],now)
  const attempts=rows.get(`${scope.gameId}:${slot}`)??[],first=attempts.find(row=>row.attempt===0)
  if(!first||nflPublicBrowserDecision(scope.kickoff,scope.observed,attempts,now).reason!=='retry-cooldown')return null
  // An authenticated admin may expedite the single retry only after a real
  // completed dispatcher receipt proves this exact game imported nothing.
  // Timeouts/unknown creates never qualify; the original marker is retained.
  const receipt=await admin.from('pipeline_runs').select('started_at,finished_at,details')
    .eq('job_name','poll-pikkit-nfl-picks').gte('finished_at',new Date(first.at).toISOString())
    .order('started_at',{ascending:false}).limit(12).abortSignal(AbortSignal.timeout(1500))
  if(receipt.error)return null
  const confirmed=(receipt.data??[]).some(run=>{
    const finished=Date.parse(run.finished_at??'')
    return Number.isFinite(finished)&&finished>=first.at&&finished<=now&&Array.isArray(run.details?.results)
      &&run.details.results.some((result:{gameId?:string;skipped?:boolean;error?:string})=>result.gameId===scope.gameId&&result.skipped===true
        &&['No NFL public-pick markets found','NFL game link not found on Pikkit'].includes(result.error??''))
  })
  return confirmed?insertNflBrowserAttempt(admin,'public',scope.gameId,slot,1,now):null
}

async function insertNflBrowserAttempt(
  admin: SupabaseClient, source: NflBrowserSource, gameId: string,
  slot: NflBrowserReservation['payload']['slot'], attempt: 0 | 1, now: number,
): Promise<NflBrowserReservation | null> {
  const key = nflBrowserReservationKey(source, gameId, slot, attempt)
  const stamp=new Date(now).toISOString()
  const reservationId=randomUUID()
  const payload = { version: 1, source, gameId, slot, attempt, reservationId } as const
  const {data,error}=await admin.from('nba_source_cache').insert({key,payload,fetched_at:stamp,expires_at:new Date(now+7*86_400_000).toISOString()}).select('key').abortSignal(AbortSignal.timeout(12_000)).maybeSingle()
  if(error?.code==='23505') return null
  if(error || !data || data.key!==key) throw new Error('NFL browser reservation could not be confirmed')
  return {key,fetchedAt:stamp,reservationId,payload}
}

/** Remove only this caller's exact marker after its own verified no-create
 * denial. A stale cleanup cannot delete a newer writer's reservation. An
 * unknown delete result is never itself a reason to dispatch a browser. */
export async function releaseNflBrowserAttempt(admin: SupabaseClient, reservation: NflBrowserReservation): Promise<boolean> {
  if (reservation.key !== nflBrowserReservationKey(reservation.payload.source, reservation.payload.gameId, reservation.payload.slot, reservation.payload.attempt)
    || !Number.isFinite(Date.parse(reservation.fetchedAt))
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reservation.reservationId)) throw new Error('Invalid NFL browser reservation')
  const {data,error}=await admin.from('nba_source_cache').delete().eq('key',reservation.key).eq('fetched_at',reservation.fetchedAt)
    .contains('payload',{reservationId:reservation.reservationId}).select('key').abortSignal(AbortSignal.timeout(12_000)).maybeSingle()
  if(error) throw new Error('NFL browser reservation release could not be confirmed')
  return data?.key===reservation.key
}

const nflBrowserBatchKey = (source: NflBrowserSource, id: string) => `nfl:browser:v1:${source}-batch:${id}`
const isBatchId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)

export async function registerNflBrowserBatch(admin: SupabaseClient, source: NflBrowserSource, gameIds: readonly string[], reservations: readonly NflBrowserReservation[]) {
  if (!gameIds.length || gameIds.length > (source === 'fanduel' ? 1 : 4) || gameIds.length !== reservations.length
    || reservations.some((row, index) => row.payload.source !== source || row.payload.gameId !== gameIds[index])) {
    throw new Error('Invalid NFL browser batch')
  }
  const id = randomUUID()
  const now = Date.now()
  const games = gameIds.map((gameId, index) => ({
    gameId, key: reservations[index].key, reservationId: reservations[index].reservationId,
  }))
  const { error } = await admin.from('nba_source_cache').insert({
    key: nflBrowserBatchKey(source, id), payload: { games },
    fetched_at: new Date(now).toISOString(), expires_at: new Date(now + 180_000).toISOString(),
  }).abortSignal(AbortSignal.timeout(5000))
  if (error) throw new Error('NFL browser batch could not be recorded')
  return id
}

export async function matchesNflBrowserBatch(admin: SupabaseClient, source: NflBrowserSource, id: string, gameIds: readonly string[]) {
  if (!isBatchId(id) || !gameIds.length || gameIds.length > 4) return false
  const { data, error } = await admin.from('nba_source_cache').select('payload')
    .eq('key', nflBrowserBatchKey(source, id)).gt('expires_at', new Date().toISOString())
    .abortSignal(AbortSignal.timeout(5000)).maybeSingle()
  if (error) throw new Error('NFL browser batch could not be read')
  const stored: unknown = data?.payload?.games
  return Array.isArray(stored) && stored.length === gameIds.length
    && new Set(stored.map(game => game?.gameId)).size === gameIds.length
    && stored.every(game => gameIds.includes(game?.gameId))
}

export async function recordNflPublicSourceEmpty(admin: SupabaseClient, reservation: NflBrowserReservation) {
  if (reservation.payload.source !== 'public' || reservation.payload.attempt !== 0) return
  const { error } = await admin.from('nba_source_cache').update({
    payload: { ...reservation.payload, sourceEmpty: true },
  }).eq('key', reservation.key).eq('fetched_at', reservation.fetchedAt)
    .contains('payload', { reservationId: reservation.reservationId })
    .abortSignal(AbortSignal.timeout(5000))
  if (error) throw new Error('NFL public source receipt could not be recorded')
}
