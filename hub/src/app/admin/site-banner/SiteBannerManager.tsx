'use client'

import auditControls from '@/components/admin/adminAuditControls.module.css'

import workspaceFields from '@/components/settings/workspaceFields.module.css'

import { Pressable } from '@/components/ui/Pressable'

import { SiteInput } from '@/components/ui/SiteInput'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { EmojiPicker } from '@/components/social/EmojiPicker'
import { LinkifiedText } from '@/components/social/LinkifiedText'
import { BANNER_PRESETS, type SiteBanner } from '@/lib/banner'
import { X } from 'lucide-react'
import { Switch as Toggle } from '@/components/ui/Switch'

export function SiteBannerManager({ initialBanner }: { initialBanner: SiteBanner | null }) {
  const [message, setMessage] = useState(initialBanner?.message ?? '')
  const [bgColor, setBgColor] = useState(initialBanner?.bg_color ?? '#22c55e')
  const [textColor, setTextColor] = useState(initialBanner?.text_color ?? '#052e16')
  const [isActive, setIsActive] = useState(initialBanner?.is_active ?? false)
  const [dismissible, setDismissible] = useState(initialBanner?.dismissible ?? true)
  const [linkUrl, setLinkUrl] = useState(initialBanner?.link_url ?? '')
  const [linkLabel, setLinkLabel] = useState(initialBanner?.link_label ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const supabase = createClient()
  const router = useRouter()

  function insertAtCursor(insertion: string) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? message.length
    const end = el?.selectionEnd ?? message.length
    const next = message.slice(0, start) + insertion + message.slice(end)
    setMessage(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + insertion.length, start + insertion.length)
    })
  }

  async function save() {
    setSaving(true)
    setError('')
    setSaved(false)
    const { error: err } = await supabase.from('site_banner').update({
      message: message.trim(),
      bg_color: bgColor,
      text_color: textColor,
      is_active: isActive,
      dismissible,
      link_url: linkUrl.trim() || null,
      link_label: linkLabel.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', 1)
    setSaving(false)
    if (err) { setError(err.message); return }
    setSaved(true)
    router.refresh()
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="space-y-6">
      {error && <div className="bg-[color-mix(in_srgb,var(--red)_10%,transparent)] border border-[color-mix(in_srgb,var(--red)_20%,transparent)] rounded-xl px-4 py-3 text-sm text-[var(--red)]">{error}</div>}

      {/* Live preview — same markup/logic as the real SiteBanner component */}
      <div>
        <p className="text-xs font-bold text-[var(--text-2)] uppercase tracking-wider mb-2">Preview</p>
        <div className="rounded-xl overflow-hidden border border-[var(--border)]">
          {message.trim() ? (
            <div style={{ position: 'relative', background: bgColor, color: textColor }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '8px 40px', fontSize: 13, fontWeight: 700, textAlign: 'center', lineHeight: 1.4, flexWrap: 'wrap',
              }}>
                <span><LinkifiedText text={message} /></span>
                {linkUrl.trim() && (
                  <span style={{ textDecoration: 'underline', fontWeight: 700 }}>{linkLabel.trim() || 'Learn more'} →</span>
                )}
              </div>
              {dismissible && (
                <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', opacity: 0.65 }}>
                  <X size={14} />
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text-3)] text-center">Nothing to show — write a message below.</div>
          )}
        </div>
        {!isActive && <p className="text-xs text-[var(--text-3)] mt-1.5">Inactive — this preview is what it'll look like once you flip it on, not what's live right now.</p>}
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
        <div>
          <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Message</label>
          <textarea aria-label="Message"
            ref={textareaRef}
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="🚧 We're doing scheduled maintenance — some features may be unavailable."
            rows={2}
            maxLength={280}
            className={workspaceFields.textarea + " ss-textarea " + ("w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)] resize-none")}
          />
          <div className="flex items-center justify-between mt-1.5">
            <EmojiPicker onSelect={insertAtCursor} />
            <span className="text-xs text-[var(--text-3)]">{message.length}/280</span>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Link URL (optional)</label>
            <SiteInput aria-label="Link URL (optional)" value={linkUrl} onChange={e => setLinkUrl(e.target.value)} placeholder="https://…"
              className="w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Link label</label>
            <SiteInput aria-label="Link label" value={linkLabel} onChange={e => setLinkLabel(e.target.value)} placeholder="Learn more"
              className="w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Colors</label>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <input aria-label="Background" type="color" value={bgColor} onChange={e => setBgColor(e.target.value)}
                className={workspaceFields.nativeChoice + " ss-native-choice " + auditControls.nativeColor + " " + ("w-9 h-9 rounded-lg border border-[var(--border-2)] bg-[var(--surface-2)] cursor-pointer")} />
              <span className="text-xs text-[var(--text-3)]">Background</span>
            </div>
            <div className="flex items-center gap-2">
              <input aria-label="Text" type="color" value={textColor} onChange={e => setTextColor(e.target.value)}
                className={workspaceFields.nativeChoice + " ss-native-choice " + auditControls.nativeColor + " " + ("w-9 h-9 rounded-lg border border-[var(--border-2)] bg-[var(--surface-2)] cursor-pointer")} />
              <span className="text-xs text-[var(--text-3)]">Text</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {BANNER_PRESETS.map(p => (
                <WorkspaceButton variant="plain"
                  key={p.label}
                  type="button"
                  onClick={() => { setBgColor(p.bg); setTextColor(p.text) }}
                  title={p.label}
                  className="w-7 h-7 rounded-full border-2 border-[var(--border-2)] hover:border-[var(--border-3)] transition-colors"
                  style={{ background: p.bg }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 pt-1">
          <Toggle checked={isActive} onChange={setIsActive} label="Active" />
          <Toggle checked={dismissible} onChange={setDismissible} label="Dismissible" />
        </div>

        <Pressable onClick={save} disabled={saving}
          className="bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] disabled:opacity-40 text-[var(--accent-fg)] font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">
          {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save Banner'}
        </Pressable>
      </div>
    </div>
  )
}
