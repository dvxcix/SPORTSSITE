import 'server-only'
import {nbaSharedCache} from '@/lib/nbaSharedCache'
import {encodeNbaOddsBoard,decodeNbaOddsBoard} from './nbaOddsBoardCacheCodec'
import type {NbaPackedBoard} from './nbaFullOddsBoard'

/** Same shared lease, expiry, stale policy and phase key; smaller storage.
 * Decoding occurs only on the server. Browsers receive ordinary board JSON. */
export async function nbaOddsBoardCache(key:string,ttl:number,stale:number,load:()=>Promise<NbaPackedBoard>,lease=55,backoff=15) {
 const result=await nbaSharedCache(key,ttl,stale,async()=>encodeNbaOddsBoard(await load()),lease,backoff)
 return {...result,value:decodeNbaOddsBoard(result.value)}
}
