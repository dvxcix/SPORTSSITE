'use client'

import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { AnimatedSelect, AnimatedSelectContent, AnimatedSelectGroup, AnimatedSelectItem, AnimatedSelectTrigger } from '@/components/premium/animated-select'
import { cn } from '@/lib/utils'

export type SiteSelectOption = { value: string; label: ReactNode; textValue?: string; disabled?: boolean; group?: string; description?: ReactNode }
export type SiteSelectProps = {
  value?: string; defaultValue?: string; onValueChange?: (value: string) => void
  options: readonly SiteSelectOption[]; name?: string; form?: string; required?: boolean
  disabled?: boolean; invalid?: boolean; id?: string; className?: string; style?: CSSProperties
  'aria-label'?: string; 'aria-labelledby'?: string; 'aria-describedby'?: string
  searchable?: boolean; placeholder?: ReactNode
}

/** SlipSurge form adapter over the licensed BEUI select. Values are never remapped. */
export function SiteSelect({ options, className, style, id, searchable, placeholder, 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, ...props }: SiteSelectProps) {
  const groups = [...new Set(options.map(option => option.group ?? ''))]
  return <AnimatedSelect {...props} id={id}>
    <AnimatedSelectTrigger style={style} aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy} className={cn('ss-select w-full rounded-[var(--radius-sm)]', className)}>
      {props.value !== undefined ? <span className="min-w-0 truncate">{options.find(option => option.value === props.value)?.label ?? placeholder}</span> : undefined}
    </AnimatedSelectTrigger>
    <AnimatedSelectContent searchable={searchable ?? options.length > 10} className="ss-select-menu" minWidth={248}>
      {groups.map(group => {
        const items = options.filter(option => (option.group ?? '') === group).map(option => <AnimatedSelectItem key={option.value} value={option.value} textValue={option.textValue} disabled={option.disabled} description={option.description}>{option.label}</AnimatedSelectItem>)
        return group ? <AnimatedSelectGroup key={group} label={group}>{items}</AnimatedSelectGroup> : <Fragment key="ungrouped">{items}</Fragment>
      })}
    </AnimatedSelectContent>
  </AnimatedSelect>
}
