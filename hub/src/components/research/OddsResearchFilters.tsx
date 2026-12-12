'use client'

import { SelectField } from '@/components/ui/SelectField'
import type { OddsResearchFilters as Filters, OddsResearchSort, ShareDirection } from '@/lib/publicPickShares'

export function PublicShareSortOptions(){return <><option value="team_gain">Team share · gain</option><option value="team_loss">Team share · loss</option><option value="category_gain">Category share · gain</option><option value="category_loss">Category share · loss</option></>}

/** Independent AND filters. No callback changes another filter, the selected
 * market/book/line or either sort priority. Parent owns the controlled state. */
export function OddsResearchFilters({value,onChange,includeMovement=true}:{value:Filters;onChange:(value:Filters)=>void;includeMovement?:boolean}) {
  const direction=(key:'movement'|'team'|'category',label:string)=><label key={key}>{label}<SelectField aria-label={label} value={value[key]} onChange={event=>onChange({...value,[key]:event.target.value as ShareDirection})}><option value="any">Any direction</option><option value="gain">{key==='movement'?'Shortened':'Gained share'}</option><option value="loss">{key==='movement'?'Lengthened':'Lost share'}</option><option value="flat">Unchanged</option><option value="unavailable">Comparison unavailable</option></SelectField></label>
  return <>
    {includeMovement&&direction('movement','Odds movement')}{direction('team','Team share movement')}{direction('category','Category share movement')}
    <label>Then by<SelectField aria-label="Secondary odds board sort" value={value.secondary} onChange={event=>onChange({...value,secondary:event.target.value as OddsResearchSort|'none'})}><option value="none">Player name</option><option value="lengthened">Most lengthened</option><option value="shortened">Most shortened</option><PublicShareSortOptions/></SelectField></label>
  </>
}
