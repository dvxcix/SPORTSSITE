'use client'

import { Children, Fragment, forwardRef, isValidElement, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import { SiteSelect, type SiteSelectOption } from './SiteSelect'

function optionsOf(children: ReactNode, group?: string, disabledGroup = false): SiteSelectOption[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; label?: string; disabled?: boolean }>(child)) return []
    if (child.type === Fragment) return optionsOf(child.props.children, group, disabledGroup)
    if (child.type === 'optgroup') return optionsOf(child.props.children, child.props.label, disabledGroup || !!child.props.disabled)
    if (child.type !== 'option') return []
    const text = Children.toArray(child.props.children).filter(value => typeof value === 'string' || typeof value === 'number').join('')
    return [{ value: String(child.props.value ?? text), label: child.props.children, textValue: text, disabled: disabledGroup || child.props.disabled, group }]
  })
}

/** Preserves native form submission and genuine change events for existing board filters. */
export const SelectField = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function SelectField({ children, value, defaultValue, onChange, onInvalid, className, style, multiple, size, ...props }, forwardedRef) {
  const nativeRef = useRef<HTMLSelectElement>(null)
  const labelId = useId()
  const [nativeLabels, setNativeLabels] = useState<string>()
  const options = optionsOf(children)
  const firstValue = options[0]?.value ?? ''
  const layoutStyle: CSSProperties = {}, controlStyle: CSSProperties = {}
  for (const [key, entry] of Object.entries(style ?? {})) {
    const target = /^(width|minWidth|maxWidth|height|minHeight|maxHeight|flex|flexGrow|flexShrink|flexBasis|grid|gridColumn|gridRow|alignSelf|justifySelf|order|margin|marginTop|marginRight|marginBottom|marginLeft|marginInline|marginBlock|position|top|left|right|bottom|zIndex|display)$/.test(key) ? layoutStyle : controlStyle
    Object.assign(target, { [key]:entry })
  }
  const [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? firstValue))
  useImperativeHandle(forwardedRef, () => nativeRef.current!, [])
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
    <SiteSelect value={String(value ?? uncontrolled)} options={options} disabled={props.disabled} required={props.required} id={props.id ? `${props.id}-control` : undefined} aria-label={props['aria-label'] ?? props.title} aria-labelledby={props['aria-labelledby'] ?? nativeLabels} aria-describedby={props['aria-describedby']} className={className} style={controlStyle} onValueChange={next => {
      const field = nativeRef.current
      if (!field) return
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(field, next)
      field.dispatchEvent(new Event('change', { bubbles: true }))
    }}/>
  </span>
})
