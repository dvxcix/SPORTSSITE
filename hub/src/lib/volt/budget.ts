import type {VoltModel} from './efficiency'
export type VoltSpendBudget={maxUsd:number;beforeCall:()=>Promise<void>}
/** Conservative preflight: UTF-8 bytes plus protocol allowance, highest input
 * cache-write rate and the entire possible output. Actual usage settles later. */
export function voltTurnUpperUsd(model:VoltModel,bodyBytes:number,outputTokens:number){
 const input=bodyBytes+4096,rate=model==='claude-opus-5-5'?8:model==='claude-sonnet-5-5'?4:input>100000?1:.2
 const output=model==='claude-opus-5-5'?20:model==='claude-sonnet-5-5'?10:input>100000?2.5:.5
 return Math.ceil((input*rate+outputTokens*output)/1e6*1e6)/1e6
}
