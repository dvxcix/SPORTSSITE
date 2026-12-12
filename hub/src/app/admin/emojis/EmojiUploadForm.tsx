'use client'

import workspaceFields from '@/components/settings/workspaceFields.module.css'

import { Pressable } from '@/components/ui/Pressable'

import { SiteInput } from '@/components/ui/SiteInput'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { SiteSelect } from '@/components/ui/SiteSelect'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { invalidateCustomEmojiCache } from '@/lib/emoji'
import { uploadMedia } from '@/lib/uploadMedia'
import { Trash2, Plus, Pencil } from 'lucide-react'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { SafeImage } from '@/components/ui/SafeImage'

type Category = { id: string; name: string; sort_order: number }
type CustomEmojiRow = { id: string; code: string; image_url: string; category_id: string | null; category: { name: string } | null; created_at: string }

const CODE_RE = /^[a-z0-9_]{2,30}$/

export function EmojiUploadForm({ userId, initialEmojis, initialCategories }: {
  userId: string; initialEmojis: CustomEmojiRow[]; initialCategories: Category[]
}) {
  const [emojis, setEmojis] = useState(initialEmojis)
  const [categories, setCategories] = useState(initialCategories)
  const [code, setCode] = useState('')
  const [categoryId, setCategoryId] = useState(initialCategories[0]?.id ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const supabase = createClient()
  const router = useRouter()
  const { confirm, notify } = useFeedback()

  async function addCategory() {
    const name = newCategoryName.trim()
    if (!name) return
    setAddingCategory(true)
    const { data, error: err } = await supabase.from('custom_emoji_categories')
      .insert({ name, sort_order: categories.length })
      .select('*').single()
    setAddingCategory(false)
    if (err) { setError(err.code === '23505' ? `Category "${name}" already exists.` : err.message); return }
    const next = [...categories, data as Category]
    setCategories(next)
    if (!categoryId) setCategoryId((data as Category).id)
    setNewCategoryName('')
  }

  async function removeCategory(id: string) {
    const inUse = emojis.filter(e => e.category_id === id).length
    if (!await confirm({
      title: 'Delete emoji category?',
      message: inUse > 0
        ? `${inUse} emoji(s) will remain available under Other in the picker.`
        : 'This empty category will be permanently removed.',
      confirmLabel: 'Delete category',
      tone: 'warning',
    })) return
    const { error } = await supabase.from('custom_emoji_categories').delete().eq('id', id)
    if (error) { notify({ title: 'Category not deleted', message: error.message, tone: 'error' }); return }
    setCategories(c => c.filter(x => x.id !== id))
    setEmojis(e => e.map(x => x.category_id === id ? { ...x, category_id: null, category: null } : x))
    if (categoryId === id) setCategoryId('')
    invalidateCustomEmojiCache()
    router.refresh()
  }

  async function upload() {
    const normalized = code.trim().toLowerCase()
    if (!CODE_RE.test(normalized)) { setError('Code must be 2-30 letters, numbers, or underscores — no colons or spaces.'); return }
    if (!file) { setError('Choose an image file.'); return }
    setError('')
    setUploading(true)
    try {
      const uploaded = await uploadMedia(file, 'emojis')
      if ('error' in uploaded) { setError(uploaded.error); return }
      const { publicUrl } = uploaded

      const { data, error: insertErr } = await supabase.from('custom_emojis')
        .insert({ code: normalized, image_url: publicUrl, uploaded_by: userId, category_id: categoryId || null })
        .select('*, category:custom_emoji_categories(name)').single()
      if (insertErr) {
        setError(insertErr.code === '23505' ? `:${normalized}: already exists.` : insertErr.message)
        return
      }
      setEmojis(e => [data as CustomEmojiRow, ...e])
      invalidateCustomEmojiCache()
      setCode(''); setFile(null)
      router.refresh()
    } finally {
      setUploading(false)
    }
  }

  async function updateEmoji(id: string, patch: { code: string; categoryId: string; file: File | null }) {
    const normalized = patch.code.trim().toLowerCase()
    if (!CODE_RE.test(normalized)) { setError('Code must be 2-30 letters, numbers, or underscores — no colons or spaces.'); return false }
    setError('')
    const update: Record<string, any> = { code: normalized, category_id: patch.categoryId || null }
    if (patch.file) {
      const uploaded = await uploadMedia(patch.file, 'emojis')
      if ('error' in uploaded) { setError(uploaded.error); return false }
      update.image_url = uploaded.publicUrl
    }
    const { data, error: err } = await supabase.from('custom_emojis').update(update).eq('id', id)
      .select('*, category:custom_emoji_categories(name)').single()
    if (err) {
      setError(err.code === '23505' ? `:${normalized}: already exists.` : err.message)
      return false
    }
    setEmojis(e => e.map(x => x.id === id ? (data as CustomEmojiRow) : x))
    invalidateCustomEmojiCache()
    router.refresh()
    return true
  }

  async function remove(id: string) {
    if (!await confirm({ title: 'Delete custom emoji?', message: 'Existing :code: text using it will stop rendering as an image.', confirmLabel: 'Delete emoji', tone: 'error' })) return
    const { error } = await supabase.from('custom_emojis').delete().eq('id', id)
    if (error) { notify({ title: 'Emoji not deleted', message: error.message, tone: 'error' }); return }
    setEmojis(e => e.filter(x => x.id !== id))
    invalidateCustomEmojiCache()
    router.refresh()
  }

  const grouped = groupByCategory(emojis)

  return (
    <div className="space-y-6">
      {error && <div className="bg-[color-mix(in_srgb,var(--red)_10%,transparent)] border border-[color-mix(in_srgb,var(--red)_20%,transparent)] rounded-xl px-4 py-3 text-sm text-[var(--red)]">{error}</div>}

      {/* Category management */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4">
        <p className="text-xs font-bold text-[var(--text-2)] uppercase tracking-wider mb-3">Categories</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {categories.map(c => (
            <div key={c.id} className="flex items-center gap-1.5 bg-[var(--surface-2)] rounded-full pl-3 pr-1 py-1">
              <span className="text-xs font-bold text-[var(--text-1)]">{c.name}</span>
              <span className="text-[12px] text-[var(--text-3)]">{emojis.filter(e => e.category_id === c.id).length}</span>
              <WorkspaceButton variant="plain" type="button" onClick={() => removeCategory(c.id)} aria-label={`Delete ${c.name} emoji category`} className="text-[var(--text-3)] hover:text-[var(--red)] p-1">
                <Trash2 size={11} />
              </WorkspaceButton>
            </div>
          ))}
          {categories.length === 0 && <p className="text-xs text-[var(--text-3)]">No categories yet — add one below.</p>}
        </div>
        <div className="flex gap-2">
          <SiteInput aria-label="New emoji category name" value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addCategory()}
            placeholder="New category name (e.g. MLB, NBA)…"
            className="min-w-0 flex-1 bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
          <WorkspaceButton variant="plain" type="button" onClick={addCategory} disabled={addingCategory || !newCategoryName.trim()}
            className="flex shrink-0 items-center gap-1 bg-[var(--surface-2)] hover:bg-[var(--surface-3)] disabled:opacity-40 text-[var(--text-1)] text-xs font-bold px-3 rounded-lg transition-colors">
            <Plus size={13} /> Add
          </WorkspaceButton>
        </div>
      </div>

      {/* Upload */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-3">
        <div className="flex gap-3 items-end flex-wrap">
          <div>
            <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Code</label>
            <div className="flex items-center gap-1">
              <span className="text-[var(--text-3)] text-sm">:</span>
              <SiteInput aria-label="Emoji shortcode" value={code} onChange={e => setCode(e.target.value.toLowerCase())}
                placeholder="ath"
                className="w-28 bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
              <span className="text-[var(--text-3)] text-sm">:</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Category</label>
            <SiteSelect value={String(categoryId)} onValueChange={nextValue => setCategoryId(nextValue)} className="bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" options={[{ value: String(""), label: ("Uncategorized").trim() }, ...(categories.map(c => ({ value: String(c.id), label: (String(c.name)).trim() })))]}/>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Image</label>
            <input aria-label="Emoji image" type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)}
              className={workspaceFields.file + " ss-native-file " + ("text-xs text-[var(--text-2)] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[var(--surface-2)] file:text-[var(--text-1)] hover:file:bg-[var(--surface-3)]")} />
          </div>
          <WorkspaceButton variant="plain" type="button" onClick={upload} disabled={uploading || !code.trim() || !file}
            className="bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] disabled:opacity-40 text-[var(--accent-fg)] font-semibold px-4 py-2 rounded-xl text-sm transition-colors">
            {uploading ? 'Uploading…' : 'Add Emoji'}
          </WorkspaceButton>
        </div>
      </div>

      {/* Emoji list, grouped by category */}
      <div className="space-y-5">
        {emojis.length === 0 ? (
          <p className="text-sm text-[var(--text-3)]">No custom emojis yet.</p>
        ) : (
          grouped.map(group => (
            <div key={group.label}>
              <p className="text-xs font-bold text-[var(--text-3)] uppercase tracking-wider mb-2">{group.label} · {group.items.length}</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {group.items.map(e => (
                  editingId === e.id ? (
                    <EmojiEditRow
                      key={e.id}
                      emoji={e}
                      categories={categories}
                      onSave={patch => updateEmoji(e.id, patch).then(ok => { if (ok) setEditingId(null) })}
                      onCancel={() => setEditingId(null)}
                    />
                  ) : (
                    <div key={e.id} className="flex items-center gap-3 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2">
                      <SafeImage src={e.image_url} alt={e.code} className="w-8 h-8 object-contain rounded shrink-0" />
                      <span className="text-sm text-[var(--text-2)] font-mono truncate flex-1">:{e.code}:</span>
                      <WorkspaceButton variant="plain" type="button" onClick={() => setEditingId(e.id)} className="text-[var(--text-3)] hover:text-[var(--text-1)] shrink-0" aria-label={`Edit ${e.code} emoji`}>
                        <Pencil size={13} />
                      </WorkspaceButton>
                      <WorkspaceButton variant="plain" type="button" onClick={() => remove(e.id)} className="text-[var(--text-3)] hover:text-[var(--red)] shrink-0" aria-label={`Delete ${e.code} emoji`}>
                        <Trash2 size={14} />
                      </WorkspaceButton>
                    </div>
                  )
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// Inline edit — replaces the emoji's grid tile in place rather than opening
// a modal, matching the rest of this page's flat/no-modal style. Renaming
// the code doesn't touch already-posted text using the old :code: (it'll
// just stop rendering as an image), same tradeoff already called out for
// deleting an emoji.
function EmojiEditRow({ emoji, categories, onSave, onCancel }: {
  emoji: CustomEmojiRow
  categories: Category[]
  onSave: (patch: { code: string; categoryId: string; file: File | null }) => void
  onCancel: () => void
}) {
  const [code, setCode] = useState(emoji.code)
  const [categoryId, setCategoryId] = useState(emoji.category_id ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const preview = file ? URL.createObjectURL(file) : emoji.image_url

  async function save() {
    setSaving(true)
    try {
      await onSave({ code, categoryId, file })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="col-span-2 sm:col-span-3 bg-[var(--surface)] border border-[color-mix(in_srgb,var(--green)_40%,transparent)] rounded-xl p-3 space-y-2">
      <div className="flex gap-3 items-end flex-wrap">
        <SafeImage src={preview} alt="" className="w-9 h-9 object-contain rounded shrink-0" />
        <div>
          <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Code</label>
          <div className="flex items-center gap-1">
            <span className="text-[var(--text-3)] text-sm">:</span>
            <SiteInput value={code} onChange={e => setCode(e.target.value.toLowerCase())}
              className="w-28 bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
            <span className="text-[var(--text-3)] text-sm">:</span>
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Category</label>
          <SiteSelect value={String(categoryId)} onValueChange={nextValue => setCategoryId(nextValue)} className="bg-[var(--surface-2)] border border-[var(--border-2)] rounded-lg px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" options={[{ value: String(""), label: ("Uncategorized").trim() }, ...(categories.map(c => ({ value: String(c.id), label: (String(c.name)).trim() })))]}/>
        </div>
        <div>
          <label className="block text-xs font-bold text-[var(--text-2)] mb-1.5">Replace image (optional)</label>
          <input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0] ?? null)}
            className={workspaceFields.file + " ss-native-file " + ("text-xs text-[var(--text-2)] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[var(--surface-2)] file:text-[var(--text-1)] hover:file:bg-[var(--surface-3)]")} />
        </div>
      </div>
      <div className="flex gap-2">
        <Pressable onClick={save} disabled={saving || !code.trim()}
          className="bg-[var(--accent-fill)] hover:bg-[var(--accent-fill)] disabled:opacity-40 text-[var(--accent-fg)] font-semibold px-4 py-2 rounded-xl text-sm transition-colors">
          {saving ? 'Saving…' : 'Save'}
        </Pressable>
        <Pressable onClick={onCancel} className="text-xs font-bold border border-[var(--border-2)] text-[var(--text-2)] hover:bg-[var(--surface-2)] px-4 py-2 rounded-xl transition-colors">
          Cancel
        </Pressable>
      </div>
    </div>
  )
}

function groupByCategory(emojis: CustomEmojiRow[]): { label: string; items: CustomEmojiRow[] }[] {
  const byLabel = new Map<string, CustomEmojiRow[]>()
  for (const e of emojis) {
    const label = e.category?.name ?? 'Uncategorized'
    if (!byLabel.has(label)) byLabel.set(label, [])
    byLabel.get(label)!.push(e)
  }
  const groups = Array.from(byLabel.entries()).map(([label, items]) => ({ label, items }))
  groups.sort((a, b) => (a.label === 'Uncategorized' ? 1 : b.label === 'Uncategorized' ? -1 : a.label.localeCompare(b.label)))
  return groups
}
