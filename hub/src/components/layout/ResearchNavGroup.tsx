'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { ResearchToolGroup } from './researchToolCatalog'
export { researchToolGroup, type ResearchToolGroup } from './researchToolCatalog'

export function ResearchNavGroup({ label, active, children }: { label: ResearchToolGroup; active: boolean; children: ReactNode }) {
  const [state, setState] = useState({ active, open: active })
  if (state.active !== active) setState({ active, open: active })
  return <section className="ss-research-nav-group">
    <button type="button" aria-expanded={state.open} onClick={() => setState(value => ({ ...value, open: !value.open }))}><span>{label}</span><ChevronDown size={13} aria-hidden="true"/></button>
    <div hidden={!state.open}>{children}</div>
  </section>
}
