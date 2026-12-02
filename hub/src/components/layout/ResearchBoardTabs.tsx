'use client'

import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, LayoutGrid } from 'lucide-react'
import { researchToolSections, researchWorkspaceValue } from './researchToolCatalog'
import styles from './ResearchBoardTabs.module.css'

/** The native app's board rail, shared by both web research workspaces. */
export function ResearchBoardTabs({ sport, value, onSelect, disabled = false }: {
  sport: 'NBA' | 'NFL'
  value: string
  onSelect: (workspace: string) => void
  disabled?: boolean
}) {
  const sections = researchToolSections(sport === 'NBA' ? 'nba' : 'nfl')
  const primary = sections[0].items
  const secondary = sections.slice(1)
  const selected = secondary.flatMap(section => section.items).find(item => researchWorkspaceValue(item) === value)
  const SelectedIcon = selected?.icon ?? LayoutGrid
  return <nav className={styles.tabs} aria-label={`${sport} boards`}>
    <div className={styles.primary}>
      {primary.map(item => <button key={item.href} type="button" disabled={disabled}
        aria-current={researchWorkspaceValue(item) === value ? 'page' : undefined}
        onClick={() => onSelect(researchWorkspaceValue(item))}>
        <item.icon size={16} aria-hidden="true" /><span>{item.shortLabel ?? item.label}</span>
      </button>)}
    </div>
    <Menu.Root>
      <Menu.Trigger asChild><button type="button" className={styles.more} disabled={disabled}
        aria-current={selected ? 'page' : undefined} aria-label={`${sport} tools: ${selected?.shortLabel ?? 'All tools'}`}>
        <SelectedIcon size={16} aria-hidden="true" /><span>{selected?.shortLabel ?? 'All tools'}</span><ChevronDown size={14} aria-hidden="true" />
      </button></Menu.Trigger>
      <Menu.Portal><Menu.Content className={styles.menu} sideOffset={8} align="end" collisionPadding={12} aria-label={`${sport} research tools`}>
        {secondary.map(section => <Menu.Group key={section.label} className={styles.group}>
          <Menu.Label className={styles.groupLabel}>{section.label}</Menu.Label>
          {section.items.map(item => <Menu.Item key={item.href} className={styles.item} onSelect={() => onSelect(researchWorkspaceValue(item))}
            aria-current={selected?.href === item.href ? 'page' : undefined}>
            <item.icon size={16} aria-hidden="true" /><span>{item.shortLabel ?? item.label}</span>
            {selected?.href === item.href && <Check size={15} aria-hidden="true" />}
          </Menu.Item>)}
        </Menu.Group>)}
      </Menu.Content></Menu.Portal>
    </Menu.Root>
  </nav>
}
