'use client'

import { Button as WorkspaceButton } from '@/components/motion/button'

import type { ReactNode } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { AnimatedDropdown, AnimatedDropdownContent, AnimatedDropdownItem, AnimatedDropdownLabel, AnimatedDropdownSeparator, AnimatedDropdownTrigger } from '@/components/premium/animated-dropdown'

export type AdminMenuAction = { label: string; icon?: ReactNode; onSelect: () => void | Promise<void>; destructive?: boolean; disabled?: boolean }

/** Licensed BEUI dropdown surface; all decisions remain in the owning action handler. */
export function AdminActionMenu({ label = 'Actions', disabled = false, actions }: { label?: string; disabled?: boolean; actions: AdminMenuAction[] }) {
  return <AnimatedDropdown>
    <AnimatedDropdownTrigger asChild><WorkspaceButton variant="plain" type="button" disabled={disabled} aria-label={label} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--control-border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-2)] hover:bg-[var(--surface-2)] disabled:opacity-50">{disabled ? <Loader2 size={14} className="animate-spin" aria-hidden="true"/> : null}{label}<ChevronDown size={14} aria-hidden="true"/></WorkspaceButton></AnimatedDropdownTrigger>
    <AnimatedDropdownContent align="end" className="min-w-52">
      <AnimatedDropdownLabel>{label}</AnimatedDropdownLabel>
      {actions.map((action, index) => <span key={action.label} className="contents">{action.destructive && index > 0 && !actions[index - 1].destructive ? <AnimatedDropdownSeparator/> : null}<AnimatedDropdownItem disabled={disabled || action.disabled} destructive={action.destructive} onSelect={() => { void action.onSelect() }} className="min-h-11 gap-2">{action.icon}<span>{action.label}</span></AnimatedDropdownItem></span>)}
    </AnimatedDropdownContent>
  </AnimatedDropdown>
}
