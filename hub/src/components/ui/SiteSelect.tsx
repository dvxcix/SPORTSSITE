'use client'

import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { AnimatedSelect, AnimatedSelectContent, AnimatedSelectGroup, AnimatedSelectItem, AnimatedSelectTrigger } from '@/components/premium/animated-select'
import { cn } from '@/lib/utils'
import { SafeImage } from './SafeImage'
import { selectArtwork, type OptionArtwork, type SelectBranding } from './selectArtwork'

export type SiteSelectOption = OptionArtwork & { value: string; label: ReactNode; textValue?: string; disabled?: boolean; group?: string; description?: ReactNode }
export type SiteSelectProps = {
  value?: string; defaultValue?: string; onValueChange?: (value: string) => void
  options: readonly SiteSelectOption[]; name?: string; form?: string; required?: boolean
  disabled?: boolean; invalid?: boolean; id?: string; className?: string; style?: CSSProperties
  'aria-label'?: string; 'aria-labelledby'?: string; 'aria-describedby'?: string
  branding?: SelectBranding; searchable?: boolean; placeholder?: ReactNode
}

function optionLabel(option: SiteSelectOption, branding?: SelectBranding) {
  const sources = selectArtwork(branding, option)
  if (!sources.length) return option.label
  return <span className="ss-choice">
    <span className="ss-choice-art" aria-hidden="true">
      {sources.map((src, index) => <SafeImage key={index} alt="" src={src} width={21} height={21}/>)}
    </span>
    <span className="ss-choice-text">{option.label}</span>
  </span>
}

/** SlipSurge form adapter over the licensed BEUI select. Values are never remapped. */
export function SiteSelect({ options, branding, className, style, id, searchable, placeholder, 'aria-label': label, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, ...props }: SiteSelectProps) {
  const selected = options.find(option => option.value === props.value)
  const groups = [...new Set(options.map(option => option.group ?? ''))]
  return <AnimatedSelect {...props} id={id}>
    <AnimatedSelectTrigger style={style} aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy} className={cn('ss-select w-full rounded-[var(--radius-sm)]', className)}>
      {props.value !== undefined ? <span className="min-w-0 truncate">{selected ? optionLabel(selected, branding) : placeholder}</span> : undefined}
    </AnimatedSelectTrigger>
    <AnimatedSelectContent searchable={searchable ?? options.length > 10} className="ss-select-menu" minWidth={248}>
      {groups.map(group => {
        const items = options.filter(option => (option.group ?? '') === group).map(option => <AnimatedSelectItem key={option.value} value={option.value} textValue={option.textValue} disabled={option.disabled} description={option.description}>{optionLabel(option, branding)}</AnimatedSelectItem>)
        return group ? <AnimatedSelectGroup key={group} label={group}>{items}</AnimatedSelectGroup> : <Fragment key="ungrouped">{items}</Fragment>
      })}
    </AnimatedSelectContent>
  </AnimatedSelect>
}
