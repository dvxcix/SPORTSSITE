'use client'

import { Children, Fragment, forwardRef, isValidElement, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import { SiteSelect, type SiteSelectOption } from './SiteSelect'
import type { SelectBranding } from './selectArtwork'

type OptionAttributes = { 'data-logo'?: string; 'data-team'?: string; 'data-opponent'?: string; 'data-league'?: string }

function optionsOf(children: ReactNode, group?: string, disabledGroup = false): SiteSelectOption[] | null {
  const options: SiteSelectOption[] = []
  for (const child of Children.toArray(children)) {
    if (!isValidElement<OptionAttributes & { value?: string | number; children?: ReactNode; label?: string; disabled?: boolean }>(child)) continue
    const { children: content, label, disabled, value } = child.props
    if (child.type === Fragment || child.type === 'optgroup') {
      const nested = optionsOf(content, child.type === Fragment ? group : label, disabledGroup || !!disabled)
      if (!nested) return null
      options.push(...nested)
    } else if (child.type === 'option') {
      const text = label ?? Children.toArray(content).filter(item => typeof item === 'string' || typeof item === 'number').join('')
      options.push({ value: String(value ?? text), label: label ?? content, textValue: text, logo: child.props['data-logo'], team: child.props['data-team'], opponent: child.props['data-opponent'], league: child.props['data-league'], disabled: disabledGroup || disabled, group })
    } else {
      // Components such as PublicShareSortOptions are opaque to React.Children.
      // Let React render them, then mirror the native collection in DOM order.
      return null
    }
  }
  return options
}

function renderedOptions(field: HTMLSelectElement): SiteSelectOption[] {
  return Array.from(field.options, option => {
    const group = option.closest('optgroup')
    return { value: option.value, label: option.label, textValue: option.label, logo: option.dataset.logo, team: option.dataset.team, opponent: option.dataset.opponent, league: option.dataset.league, disabled: option.disabled || !!group?.disabled, group: group?.label }
  })
}

/** Preserves native form submission and genuine change events for existing board filters. */
export const SelectField = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { branding?: SelectBranding }>(function SelectField({ branding, children, value, defaultValue, onChange, onInvalid, className, style, multiple, size, ...props }, forwardedRef) {
  const nativeRef = useRef<HTMLSelectElement>(null)
  const labelId = useId()
  const [nativeLabels, setNativeLabels] = useState<string>()
  const direct = optionsOf(children)
  const [resolved, setResolved] = useState<SiteSelectOption[]>([])
  const options = direct ?? resolved
  const mirror = !direct && !multiple && !(size && size > 1)
  const firstValue = options[0]?.value ?? ''
  const layoutStyle: CSSProperties = {}, controlStyle: CSSProperties = {}
  for (const [key, entry] of Object.entries(style ?? {})) {
    const target = /^(width|minWidth|maxWidth|height|minHeight|maxHeight|flex|flexGrow|flexShrink|flexBasis|grid|gridColumn|gridRow|alignSelf|justifySelf|order|margin|marginTop|marginRight|marginBottom|marginLeft|marginInline|marginBlock|position|top|left|right|bottom|zIndex|display)$/.test(key) ? layoutStyle : controlStyle
    Object.assign(target, { [key]:entry })
  }
  const [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? firstValue))
  useImperativeHandle(forwardedRef, () => nativeRef.current!, [])
  useLayoutEffect(() => {
    const field = nativeRef.current
    if (!field || !mirror) return
    const sync = () => {
      setResolved(renderedOptions(field))
      setUncontrolled(field.value)
    }
    sync()
    const Observer = field.ownerDocument.defaultView?.MutationObserver
    if (!Observer) return
    const observer = new Observer(sync)
    observer.observe(field, {
      subtree: true, childList: true, characterData: true,
      attributeFilter: ['label', 'value', 'disabled', 'data-team', 'data-opponent', 'data-logo', 'data-league'],
    })
    return () => observer.disconnect()
  }, [mirror])
  useLayoutEffect(() => {
    const labels = Array.from(nativeRef.current?.labels ?? [])
    const ids = labels.map((label, index) => {
      if (!label.id) label.id = `${labelId}-label-${index}`
      return label.id
    }).join(' ') || undefined
    setNativeLabels(current => current === ids ? current : ids)
  }, [labelId, props.id])
  useEffect(() => {
    const field = nativeRef.current
    const reset = () => setUncontrolled(String(defaultValue ?? firstValue))
    field?.form?.addEventListener('reset', reset)
    return () => field?.form?.removeEventListener('reset', reset)
  }, [defaultValue, firstValue])
  // Multi-selection and expanded native listboxes retain their platform behavior.
  if (multiple || (size && size > 1)) return <select {...props} ref={nativeRef} multiple={multiple} size={size} value={value} defaultValue={defaultValue} onChange={onChange} onInvalid={onInvalid} className={className} style={style}>{children}</select>
  return <span className="ss-select-field" style={layoutStyle}>
    <select {...props} ref={nativeRef} value={value} defaultValue={defaultValue} tabIndex={-1} aria-hidden="true" className="ss-select-native" onFocus={event => { props.onFocus?.(event); nativeRef.current?.parentElement?.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')?.focus() }} onChange={event => { setUncontrolled(event.currentTarget.value); onChange?.(event) }} onInvalid={event => { onInvalid?.(event); event.preventDefault(); nativeRef.current?.parentElement?.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')?.focus() }}>{children}</select>
    <SiteSelect branding={branding} value={String(value ?? uncontrolled)} options={options} disabled={props.disabled} required={props.required} id={props.id ? `${props.id}-control` : undefined} aria-label={props['aria-label'] ?? props.title} aria-labelledby={props['aria-labelledby'] ?? nativeLabels} aria-describedby={props['aria-describedby']} className={className} style={controlStyle} onValueChange={next => {
      const field = nativeRef.current
      if (!field) return
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(field, next)
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }}/>
  </span>
})
