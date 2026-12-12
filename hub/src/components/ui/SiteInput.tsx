'use client'

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { Input, type InputClassNames } from '@/components/motion/input'

export type SiteInputProps = InputHTMLAttributes<HTMLInputElement> & { leftIcon?: ReactNode; rightIcon?: ReactNode; classNames?: InputClassNames; error?: string | boolean; label?: string }
export const SiteInput = forwardRef<HTMLInputElement, SiteInputProps>(function SiteInput({ value, defaultValue, onChange, className, classNames, ...props }, ref) {
  return <Input {...props} ref={ref} value={value === undefined ? undefined : String(value)} defaultValue={defaultValue === undefined ? undefined : String(defaultValue)} onNativeChange={onChange} className="ss-input" classNames={{ ...classNames, field: ['ss-input-field', className, classNames?.field].filter(Boolean).join(' ') }} />
})
