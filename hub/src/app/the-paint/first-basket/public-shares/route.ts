import { NextResponse } from 'next/server'
import { requirePaintAccess } from '@/lib/paintAccess'
import { getPaintSchedule } from '@/lib/nbaPaintData'
import { nbaDate } from '@/lib/nbaPaint'
import { nbaOddsMode } from '@/lib/nbaOddsMode'
import { getNbaFirstBasketPublic } from '@/lib/nbaFirstBasketPublicData'
import { publicWorkspaceGames } from '@/lib/publicWorkspaceScope'
import type { NbaFirstBasketPublicSlate } from '@/lib/nbaFirstBasketPublic'

export const dynamic='force-dynamic'
export const maxDuration=60
export async function GET(request: Request) {
  const gate=await requirePaintAccess();if(gate.error)return gate.error
  const params=new URL(request.url).searchParams,date=params.get('date'),selected=params.get('game'),mode=nbaOddsMode(params.get('mode'))
  if(!date||nbaDate(date)!==date)return NextResponse.json({error:'Choose a valid NBA slate date'},{status:400})
  if(selected!=null&&!/^[1-9]\d{0,9}$/.test(selected))return NextResponse.json({error:'Choose a valid NBA matchup'},{status:400})
  try {
    const schedule=await getPaintSchedule(date,true)
    const scoped=publicWorkspaceGames(schedule.games,'nba')
    const games=(selected==null?scoped:scoped.filter(game=>String(game.id)===selected)).slice(0,16)
    if(selected!=null&&!games.length)return NextResponse.json({error:'Matchup not found'},{status:404})
    const activity:NbaFirstBasketPublicSlate={},failed:number[]=[]
    for(let offset=0;offset<games.length;offset+=4){
      const batch=games.slice(offset,offset+4)
      const results=await Promise.allSettled(batch.map(game=>getNbaFirstBasketPublic(game,mode)))
      results.forEach((result,index)=>{if(result.status==='fulfilled')activity[String(batch[index].id)]=result.value;else failed.push(batch[index].id)})
    }
    const result={date,mode,activity,failed}
    if(Buffer.byteLength(JSON.stringify(result))>1024*1024)throw new Error('Public research exceeds capacity')
    return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})
  } catch {return NextResponse.json({error:'First-basket public activity is temporarily unavailable'},{status:503})}
}
