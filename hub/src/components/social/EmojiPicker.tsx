'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { Search, Smile, X } from 'lucide-react'
import { EMOJI_CATEGORIES, useCustomEmojis, groupCustomEmojisByCategory } from '@/lib/emoji'
import { SafeImage } from '@/components/ui/SafeImage'
import styles from './EmojiPicker.module.css'
import { FloatingSurface } from '@/components/ui/FloatingSurface'
import { Button } from '@/components/ui/button'
import { SiteInput } from '@/components/ui/SiteInput'
import { EmojiGrid, type EmojiGridHandle, type EmojiGridItem, type GridRow } from '@/components/premium/emoji-picker/emoji-grid'

const RECENTS_KEY = 'slipsurge:recent-emojis'
const COLUMNS = 5
const ignoreGridUpdate = () => {}

// Reuse existing catalog identity and glyphs; no new dataset or recent activity.
function gridEmoji(id: string, char: string, label: string): EmojiGridItem {
  return { id, char, label: label.replaceAll('_', ' ') }
}

// Click inserts the raw unicode character for a standard emoji, or the
// :code: text for a custom one (LinkifiedText renders that back into the
// actual image wherever the post/comment is displayed — see hub/src/lib/
// emoji.ts). The compose box stays a plain textarea/input either way; this
// does NOT live-render a custom emoji's image while typing, only once
// posted, since that would need a contentEditable rich-text box instead of
// a plain text input.
export function EmojiPicker({ onSelect }: { onSelect: (insertText: string) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [recentKeys, setRecentKeys] = useState<string[]>([])
  const customEmojis = useCustomEmojis()
  const customGroups = groupCustomEmojisByCategory(customEmojis)
  const ref = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const gridRef = useRef<EmojiGridHandle>(null)
  // Panel used to always open upward-left of the trigger button
  // (bottom:110%, left:0) with no regard for the button's actual screen
  // position — fine for a desktop composer with room to spare, but a
  // trigger near the top or right edge of a narrow phone viewport (e.g.
  // this same button sitting just under the topbar, or a reaction button
  // near the right side of a post) pushed the panel up past y=0 and off
  // the right edge, landing it wherever, overlapping unrelated chrome.
  // Measured after render (real panel height varies with emoji group
  // count) and clamped to stay fully on-screen.
  const needle = query.trim().toLowerCase()
  const visibleCustomGroups = useMemo(() => customGroups.map(group => ({ ...group, emoji: group.emoji.filter(item => !needle || item.code.includes(needle) || group.label.toLowerCase().includes(needle)) })).filter(group => group.emoji.length), [customGroups, needle])
  const visibleStandardGroups = useMemo(() => EMOJI_CATEGORIES.map(group => ({ ...group, emoji: group.emoji.filter(item => !needle || item.code.includes(needle) || item.char.includes(needle) || group.label.toLowerCase().includes(needle)) })).filter(group => group.emoji.length), [needle])
  const recentEmoji = useMemo(() => recentKeys.map(key => {
    if (key.startsWith('custom:')) {
      const code = key.slice(7)
      const custom = customEmojis.find(item => item.code === code)
      return custom ? { key, code, text: `:${code}:`, imageUrl: custom.image_url } : null
    }
    const code = key.slice(9)
    const standard = EMOJI_CATEGORIES.flatMap(group => group.emoji).find(item => item.code === code)
    return standard ? { key, code, text: standard.char, imageUrl: null } : null
  }).filter((item): item is { key: string; code: string; text: string; imageUrl: string | null } => Boolean(item)), [customEmojis, recentKeys])
  const rows = useMemo<GridRow<EmojiGridItem>[]>(() => {
    const groups = [
      ...(!needle && recentEmoji.length ? [{ id: 'recent', label: 'Recent', items: recentEmoji.map(item => gridEmoji(item.key, item.text, item.code)) }] : []),
      ...visibleCustomGroups.map((group, index) => ({ id: `custom-${index}`, label: group.label, items: group.emoji.map(item => gridEmoji(`custom:${item.code}`, `:${item.code}:`, item.code)) })),
      ...visibleStandardGroups.map((group, index) => ({ id: `standard-${index}`, label: group.label, items: group.emoji.map(item => gridEmoji(`standard:${item.code}`, item.char, item.code)) })),
    ]
    return groups.flatMap(group => {
      const entries: GridRow<EmojiGridItem>[] = [{ kind: 'header', key: `${group.id}-header`, categoryId: group.id, label: group.label }]
      for (let index = 0; index < group.items.length; index += COLUMNS) entries.push({ kind: 'emojis', key: `${group.id}-${index}`, categoryId: group.id, items: group.items.slice(index, index + COLUMNS) })
      return entries
    })
  }, [needle, recentEmoji, visibleCustomGroups, visibleStandardGroups])
  const customImages = useMemo(() => new Map(customEmojis.map(item => [`custom:${item.code}`, item.image_url])), [customEmojis])

  useEffect(() => {
    let stored: string[] = []
    try { stored = JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]').filter((item: unknown) => typeof item === 'string').slice(0, 14) } catch { /* ignore corrupt local state */ }
    const timer = window.setTimeout(() => setRecentKeys(stored), 0)
    return () => window.clearTimeout(timer)
  }, [])

  function choose(key: string, text: string) {
    const next = [key, ...recentKeys.filter(item => item !== key)].slice(0, 14)
    setRecentKeys(next)
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(next)) } catch { /* storage can be unavailable */ }
    onSelect(text)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={ref} className={styles.root}>
      <Button variant="ghost" size="icon"
        type="button"
        onClick={() => setOpen(v => !v)}
        className={styles.trigger}
        aria-expanded={open}
        aria-label="Insert emoji"
      >
        <Smile size={18} aria-hidden="true" />
      </Button>

      <FloatingSurface open={open} anchorRef={ref} onClose={() => setOpen(false)} className={styles.panel} width={300} mobileSheet ariaLabel="Choose an emoji">
          <div className={styles.search}><SiteInput ref={searchRef} autoFocus value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'ArrowDown' && rows.length) { event.preventDefault(); gridRef.current?.focusFirst() } }} placeholder="Search emoji" aria-label="Search emoji" leftIcon={<Search size={16} aria-hidden="true" />} rightIcon={query ? <Button type="button" variant="ghost" size="icon" onClick={() => setQuery('')} aria-label="Clear emoji search"><X size={16} aria-hidden="true" /></Button> : undefined} /></div>
          {rows.length > 0 && <EmojiGrid rows={rows} columns={COLUMNS} tone={0} handleRef={gridRef} onPick={emoji => choose(emoji.id, emoji.char)} onPreview={ignoreGridUpdate} onCategoryInView={ignoreGridUpdate} onEscapeUp={() => searchRef.current?.focus()} label="Choose an emoji" renderEmoji={emoji => customImages.has(emoji.id) ? <SafeImage src={customImages.get(emoji.id)} alt="" className={styles.customImage} /> : emoji.char} />}
          {!visibleCustomGroups.length && !visibleStandardGroups.length && <p className="ss-emoji-empty">No matching emoji</p>}
      </FloatingSurface>
    </div>
  )
}
