'use client'

import workspaceFields from '@/components/settings/workspaceFields.module.css'

import { Pressable } from '@/components/ui/Pressable'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Check } from 'lucide-react'

export function CustomCodeEditor({ initial }: { initial: Record<string, string> }) {
  const supabase = createClient()
  const [css, setCss] = useState(initial.custom_css ?? '')
  const [js, setJs] = useState(initial.custom_js ?? '')
  const [headHtml, setHeadHtml] = useState(initial.custom_head_html ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  async function save() {
    setSaving(true)
    await supabase.from('site_settings').upsert([
      { key: 'custom_css', value: css },
      { key: 'custom_js', value: js },
      { key: 'custom_head_html', value: headHtml },
    ])
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    setSaving(false)
  }

  const taClass = "w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-xl px-4 py-3 text-sm text-[var(--text-1)] font-mono outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)] transition-all resize-y"

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-xs font-bold text-[var(--text-2)] mb-2">Custom CSS</label>
        <textarea aria-label="Custom CSS" value={css} onChange={e => setCss(e.target.value)} rows={8} placeholder="/* your custom CSS */" className={workspaceFields.textarea + " ss-textarea " + (taClass)} />
      </div>
      <div>
        <label className="block text-xs font-bold text-[var(--text-2)] mb-2">Custom JavaScript</label>
        <textarea aria-label="Custom JavaScript" value={js} onChange={e => setJs(e.target.value)} rows={8} placeholder="// your custom JS" className={workspaceFields.textarea + " ss-textarea " + (taClass)} />
      </div>
      <div>
        <label className="block text-xs font-bold text-[var(--text-2)] mb-2">Custom &lt;head&gt; HTML</label>
        <textarea aria-label="Custom <head> HTML" value={headHtml} onChange={e => setHeadHtml(e.target.value)} rows={5} placeholder="<!-- meta tags, scripts, etc. -->" className={workspaceFields.textarea + " ss-textarea " + (taClass)} />
      </div>
      <Pressable onClick={save} disabled={saving}
        className="flex items-center gap-2 bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] disabled:opacity-40 text-[var(--accent-fg)] font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors">
        {saved ? <><Check size={13} /> Saved!</> : saving ? 'Saving…' : 'Save Code'}
      </Pressable>
    </div>
  )
}
