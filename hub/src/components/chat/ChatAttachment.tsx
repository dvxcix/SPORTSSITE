'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useState } from 'react'
import { RotateCw } from 'lucide-react'
import { SafeImage } from '@/components/ui/SafeImage'

export function ChatAttachment({ src, className, alt = 'Message attachment' }: { src: string; className?: string; alt?: string }) {
  const [attempt, setAttempt] = useState(0)
  const url = attempt ? src + (src.includes('?') ? '&' : '?') + 'retry=' + attempt : src
  return <SafeImage src={url} alt={alt} className={className} fallback={<Pressable type="button" className="ss-attachment-retry" onClick={() => setAttempt(value => value + 1)}><RotateCw size={15} aria-hidden="true"/>Retry image</Pressable>}/>
}
