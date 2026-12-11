import {gzipSync,gunzipSync} from 'node:zlib'
import type {NbaPackedBoard} from './nbaFullOddsBoard'

export const NBA_ODDS_BOARD_RAW_LIMIT=8*1024*1024
const CACHE_LIMIT=1_048_576
export type NbaOddsBoardEnvelope={version:1;codec:'gzip-base64';bytes:number;data:string}

/** Storage compression preserves all recorded player research instead of
 * silently dropping market lists when a full slate reaches the JSONB limit. */
export function encodeNbaOddsBoard(board:NbaPackedBoard):NbaOddsBoardEnvelope {
 const raw=Buffer.from(JSON.stringify(board))
 if(raw.length>NBA_ODDS_BOARD_RAW_LIMIT)throw new Error('NBA odds board exceeds capacity')
 const envelope:NbaOddsBoardEnvelope={version:1,codec:'gzip-base64',bytes:raw.length,data:gzipSync(raw).toString('base64')}
 if(Buffer.byteLength(JSON.stringify(envelope))>CACHE_LIMIT)throw new Error('NBA odds cache exceeds capacity')
 return envelope
}
export function decodeNbaOddsBoard(value:NbaOddsBoardEnvelope):NbaPackedBoard {
 if(!value||value.version!==1||value.codec!=='gzip-base64'||!Number.isSafeInteger(value.bytes)||value.bytes<1||value.bytes>NBA_ODDS_BOARD_RAW_LIMIT
  ||typeof value.data!=='string'||value.data.length>CACHE_LIMIT||value.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(value.data))throw new Error('Invalid NBA odds cache')
 const compressed=Buffer.from(value.data,'base64')
 if(compressed.toString('base64')!==value.data)throw new Error('Invalid NBA odds encoding')
 const raw=gunzipSync(compressed,{maxOutputLength:value.bytes})
 if(raw.length!==value.bytes)throw new Error('Invalid NBA odds cache length')
 const board=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)) as NbaPackedBoard
 if(!board||!Array.isArray(board.players)||board.players.length>1024||!Array.isArray(board.quotes)||board.quotes.length>12000)throw new Error('Invalid NBA odds cache payload')
 return board
}
