'use client'

import workspaceFields from '@/components/settings/workspaceFields.module.css'

import { Pressable } from '@/components/ui/Pressable'

import { SiteInput } from '@/components/ui/SiteInput'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { useId, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { uploadMedia } from '@/lib/uploadMedia'
import { Switch as Toggle } from '@/components/ui/Switch'
import { Modal } from '@/components/ui/Modal'
import { ChangelogPopupBody } from '@/components/layout/ChangelogPopupBody'
import { X } from 'lucide-react'
import type { ChangelogAudience, ChangelogEntry } from '@/lib/changelog'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { SafeImage } from '@/components/ui/SafeImage'
import { changelogStillUrl } from '@/lib/changelogMedia'

const EMPTY_DRAFT = { id: null as string | null, title: '', description: '', how_to_use: '', screenshot_urls: [] as string[], audience_tier: 'all' as ChangelogAudience, is_active: false }
type Draft = typeof EMPTY_DRAFT

export function ChangelogManager({ initialEntries }: { initialEntries: ChangelogEntry[] }) {
  const fieldId = useId()
  const [entries, setEntries] = useState(initialEntries)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pendingEntries, setPendingEntries] = useState<string[]>([])
  // "Preview as popup" — the exact same Modal + ChangelogPopupBody a real
  // member sees, just fed the in-progress draft instead of a DB row, and
  // with no DB write on dismiss. This is the honest answer to "show me
  // exactly what my users will see" — not a lookalike mockup.
  const [showFullPreview, setShowFullPreview] = useState(false)
  const supabase = createClient()
  const router = useRouter()
  const { confirm, notify } = useFeedback()

  function startNew() { setDraft({ ...EMPTY_DRAFT }); setError('') }
  function startEdit(entry: ChangelogEntry) {
    setDraft({ id: entry.id, title: entry.title, description: entry.description, how_to_use: entry.how_to_use ?? '', screenshot_urls: entry.screenshot_urls, audience_tier: entry.audience_tier ?? 'all', is_active: entry.is_active })
    setError('')
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length || !draft) return
    setUploading(true)
    setError('')
    for (const file of Array.from(files)) {
      const result = await uploadMedia(file, 'changelog')
      if ('error' in result) { setError(result.error); continue }
      setDraft(d => d ? { ...d, screenshot_urls: [...d.screenshot_urls, result.publicUrl] } : d)
    }
    setUploading(false)
  }

  function removeScreenshot(url: string) {
    setDraft(d => d ? { ...d, screenshot_urls: d.screenshot_urls.filter(u => u !== url) } : d)
  }

  async function save() {
    if (!draft || !draft.title.trim() || !draft.description.trim()) { setError('Title and description are required.'); return }
    setSaving(true)
    setError('')
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (authError || !user) { setError('Sign in again before saving this update. Your draft is still here.'); return }
      const payload = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        how_to_use: draft.how_to_use.trim() || null,
        screenshot_urls: draft.screenshot_urls,
        audience_tier: draft.audience_tier,
        is_active: draft.is_active,
        updated_at: new Date().toISOString(),
      }
      const result = draft.id
        ? await supabase.from('changelog_entries').update(payload).eq('id', draft.id).select().single()
        : await supabase.from('changelog_entries').insert({ ...payload, created_by: user?.id ?? null }).select().single()
      if (result.error) { setError(result.error.message); return }
      const saved = result.data as ChangelogEntry
      setEntries(prev => draft.id ? prev.map(e => e.id === saved.id ? saved : e) : [saved, ...prev])
      setDraft(null)
      router.refresh()
    } catch {
      setError('The update could not be saved. Your draft is still here. Please retry.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(entry: ChangelogEntry) {
    if (pendingEntries.includes(entry.id)) return
    setPendingEntries(current => [...current, entry.id])
    try {
      const { error: err } = await supabase.from('changelog_entries').update({ is_active: !entry.is_active }).eq('id', entry.id)
      if (err) { notify({title:'Visibility unchanged',message:err.message,tone:'error'}); return }
      setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, is_active: !e.is_active } : e))
    } catch {
      notify({title:'Visibility unchanged',message:'The update could not be changed. Please retry.',tone:'error'})
    } finally {
      setPendingEntries(current => current.filter(id => id !== entry.id))
    }
  }

  async function remove(entry: ChangelogEntry) {
    if (!await confirm({ title: 'Delete changelog entry?', message: `Delete "${entry.title}" and clear every member's dismissal record for it?`, confirmLabel: 'Delete entry', tone: 'error' })) return
    const { error: err } = await supabase.from('changelog_entries').delete().eq('id', entry.id)
    if (err) { notify({ title: 'Entry not deleted', message: err.message, tone: 'error' }); return }
    setEntries(prev => prev.filter(e => e.id !== entry.id))
  }

  return (
    <div className="space-y-6">
      {!draft && (
        <Pressable onClick={startNew} className="bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] text-[var(--accent-fg)] font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">
          + New Entry
        </Pressable>
      )}

      {draft && (
        <>
          {/* Live preview — the SAME ChangelogPopupBody component the real
              popup renders, so this is never a hand-copied approximation
              that could drift from what a member actually sees. */}
          <div>
            <p className="text-xs font-bold text-[var(--text-2)] uppercase tracking-wider mb-2">Preview</p>
            <div className="rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]" style={{ maxWidth: 440 }}>
              <ChangelogPopupBody
                title={draft.title}
                description={draft.description}
                how_to_use={draft.how_to_use.trim() || null}
                screenshot_urls={draft.screenshot_urls}
                audienceLabel={draft.audience_tier === 'ultimate' ? 'Ultimate release' : undefined}
                dismissLabel="Preview popup"
                onDismiss={() => setShowFullPreview(true)}
              />
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
          {error && <div role="alert" className="bg-[color-mix(in_srgb,var(--red)_10%,transparent)] border border-[color-mix(in_srgb,var(--red)_20%,transparent)] rounded-xl px-4 py-3 text-sm text-[var(--red)]">{error}</div>}

          <div>
            <label htmlFor={`${fieldId}-title`} className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Title</label>
            <SiteInput id={`${fieldId}-title`} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="Custom Matrix Columns"
              className="w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
          </div>

          <div>
            <label htmlFor={`${fieldId}-description`} className="block text-xs font-bold text-[var(--text-2)] mb-1.5">What changed</label>
            <textarea id={`${fieldId}-description`} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} rows={3}
              placeholder="What shipped, in plain terms a member would recognize."
              className={workspaceFields.textarea + " ss-textarea " + ("w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)] resize-none")} />
          </div>

          <div>
            <label htmlFor={`${fieldId}-instructions`} className="block text-xs font-bold text-[var(--text-2)] mb-1.5">How to use it (optional)</label>
            <textarea id={`${fieldId}-instructions`} value={draft.how_to_use} onChange={e => setDraft({ ...draft, how_to_use: e.target.value })} rows={3}
              placeholder="Step-by-step, if it's not obvious from the description alone."
              className={workspaceFields.textarea + " ss-textarea " + ("w-full bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)] resize-none")} />
          </div>

          <div>
            <label htmlFor={`${fieldId}-screenshots`} className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Screenshots</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {draft.screenshot_urls.map(url => (
                <div key={url} className="relative">
                  <SafeImage src={changelogStillUrl(url)} alt="" className="w-20 h-20 object-cover rounded-lg border border-[var(--border-2)]" />
                  <WorkspaceButton variant="plain" type="button" onClick={() => removeScreenshot(url)} aria-label="Remove screenshot" className="absolute -top-1.5 -right-1.5 bg-[var(--surface)] border border-[var(--border-2)] rounded-full p-0.5 text-[var(--text-2)] hover:text-[var(--text-1)]">
                    <X size={10} />
                  </WorkspaceButton>
                </div>
              ))}
            </div>
            <input id={`${fieldId}-screenshots`} type="file" accept="image/*" multiple disabled={uploading} onChange={e => handleFiles(e.target.files)}
              className={workspaceFields.file + " ss-native-file " + ("text-xs text-[var(--text-2)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[var(--surface-2)] file:text-[var(--text-2)] file:text-xs")} />
            {uploading && <p className="text-xs text-[var(--text-3)] mt-1">Uploading…</p>}
          </div>

          <fieldset>
            <legend className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Audience</legend>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['all', 'All members', 'Visible to every signed-in member'],
                ['ultimate', 'Ultimate only', 'Visible only to Ultimate, admin, and beta accounts'],
              ] as const).map(([value, label, detail]) => {
                const selected = draft.audience_tier === value
                return (
                  <WorkspaceButton variant="plain"
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, audience_tier: value })}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${selected ? 'border-[color-mix(in_srgb,var(--green)_60%,transparent)] bg-[color-mix(in_srgb,var(--green)_10%,transparent)]' : 'border-[var(--border-2)] bg-[var(--surface-2)] hover:border-[var(--border-2)]'}`}
                  >
                    <span className={`block text-xs font-semibold ${selected ? 'text-[var(--green)]' : 'text-[var(--text-1)]'}`}>{label}</span>
                    <span className="mt-0.5 block text-[12px] leading-4 text-[var(--text-3)]">{detail}</span>
                  </WorkspaceButton>
                )
              })}
            </div>
          </fieldset>

          <Toggle checked={draft.is_active} onChange={v => setDraft({ ...draft, is_active: v })} label="Active" />

          <div className="flex gap-2">
            <Pressable onClick={save} disabled={saving} className="bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] disabled:opacity-40 text-[var(--accent-fg)] font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors">
              {saving ? 'Saving…' : 'Save Entry'}
            </Pressable>
            <Pressable onClick={() => setDraft(null)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors">
              Cancel
            </Pressable>
          </div>
          </div>
        </>
      )}

      {showFullPreview && draft && (
        <Modal onClose={() => setShowFullPreview(false)} maxWidth={520} zIndex={300} label="What's new in SlipSurge">
          <ChangelogPopupBody
            title={draft.title}
            description={draft.description}
            how_to_use={draft.how_to_use.trim() || null}
            screenshot_urls={draft.screenshot_urls}
            audienceLabel={draft.audience_tier === 'ultimate' ? 'Ultimate release' : undefined}
            dismissLabel="Got it. Don't show again"
            onDismiss={() => setShowFullPreview(false)}
          />
        </Modal>
      )}

      <div className="space-y-2">
        {entries.length === 0 && <p className="text-sm text-[var(--text-3)]">No entries yet.</p>}
        {entries.map(entry => (
          <div key={entry.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 flex flex-col items-stretch sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-1)] break-words">{entry.title}</p>
              <p className="text-xs text-[var(--text-3)] truncate">{entry.description}</p>
              <p className="text-[12px] text-[var(--text-3)] mt-0.5">{new Date(entry.created_at).toLocaleDateString('en-US', {timeZone:'UTC'})} · {entry.audience_tier === 'ultimate' ? 'Ultimate only' : 'All members'} · {entry.screenshot_urls.length} screenshot{entry.screenshot_urls.length === 1 ? '' : 's'}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Toggle checked={entry.is_active} disabled={pendingEntries.includes(entry.id)} onChange={() => toggleActive(entry)} ariaLabel={`${entry.title} active`} />
              <Pressable onClick={() => startEdit(entry)} className="text-xs font-bold text-[var(--text-2)] hover:text-[var(--text-1)]">Edit</Pressable>
              <Pressable onClick={() => remove(entry)} className="text-xs font-bold text-[var(--red)] hover:text-[var(--red)]">Delete</Pressable>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
