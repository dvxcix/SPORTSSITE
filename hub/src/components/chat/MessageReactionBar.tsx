'use client'

import { EmojiPicker } from '@/components/social/EmojiPicker'
import { Button } from '@/components/ui/button'

export function MessageReactionBar({
  reactions,
  disabled,
  showPicker = true,
  onToggle,
}: {
  reactions?: Record<string, { count: number; selected: boolean }>
  disabled?: boolean
  showPicker?: boolean
  onToggle: (emoji: string) => void
}) {
  const entries = Object.entries(reactions ?? {}).filter(([, value]) => value.count > 0)
  if ((disabled || !showPicker) && entries.length === 0) return null
  return <div className="ss-message-reactions" aria-label="Message reactions">
    {entries.map(([emoji, value]) => <Button variant="outline"
      key={emoji}
      type="button"
      data-selected={value.selected || undefined}
      onClick={() => onToggle(emoji)}
      disabled={disabled}
      aria-label={`${emoji} reaction, ${value.count}`}
      aria-pressed={value.selected}
    ><span>{emoji}</span><b>{value.count}</b></Button>)}
    {!disabled && showPicker ? <EmojiPicker onSelect={onToggle}/> : null}
  </div>
}
