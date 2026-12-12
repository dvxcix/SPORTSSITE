'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Layers3, ChartNoAxesCombined, Crosshair, TrendingUp } from 'lucide-react'
import type { ResearchToolGroup } from './researchToolCatalog'
export { researchToolGroup, type ResearchToolGroup } from './researchToolCatalog'

export function ResearchNavGroup({ label, active, children }: { label: ResearchToolGroup; active: boolean; children: ReactNode }) {
  const id=useId(), Icon=({Boards:Layers3,Markets:ChartNoAxesCombined,Matchups:Crosshair,Trends:TrendingUp})[label]
  const [state, setState] = useState({ active, open: active })
  if (state.active !== active) setState({ active, open: active })
  return <section className="ss-research-nav-group" data-active={active||undefined}>
    <Pressable type="button" aria-expanded={state.open} aria-controls={id} onClick={() => setState(value => ({ ...value, open: !value.open }))}><span><Icon size={16} aria-hidden="true"/>{label}</span><ChevronDown size={13} aria-hidden="true"/></Pressable>
    <div id={id} hidden={!state.open}>{children}</div>
  </section>
}
