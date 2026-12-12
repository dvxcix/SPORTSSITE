'use client'

import { mlbHeadshot } from '@slipsurge/core/mlb-api'
import { getTeamLogoUrl } from '@slipsurge/core/mlbTeamColors'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { SiteSelect } from '@/components/ui/SiteSelect'

export type PickerOption = { id: number; name: string; teamAbbr?: string | null; count: number }

// Real identities and numeric/all callbacks are preserved inside the licensed select.
export function PlayerPicker({ options, value, onChange, placeholder }: {
  options: PickerOption[]
  value: number | 'all'
  onChange: (v: number | 'all') => void
  placeholder: string
}) {
  return (
    <div style={{width:'min(100%,280px)',maxWidth:'100%',minWidth:0}}>
      <SiteSelect value={String(value)} aria-label={placeholder} searchable onValueChange={next=>onChange(next==='all'?'all':Number(next))} options={[
        {value:'all',label:placeholder,textValue:placeholder},
        ...options.map(option=>({value:String(option.id),textValue:option.name,label:<span style={{display:'flex',minWidth:0,alignItems:'center',gap:8,width:'100%'}}>
          <PlayerAvatar headshot={mlbHeadshot(option.id)} teamLogo={getTeamLogoUrl(option.teamAbbr)} teamAbbr={option.teamAbbr} name={option.name} size={24}/>
          <span style={{flex:1,minWidth:0,fontSize:13,fontWeight:550,color:'var(--text-1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{option.name}</span>
          <span style={{fontSize:12,color:'var(--text-2)',flexShrink:0}}>{option.count}</span>
        </span>})),
      ]}/>
    </div>
  )
}
