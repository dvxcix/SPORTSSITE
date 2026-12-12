
import workspaceFields from '@/components/settings/workspaceFields.module.css'

import { SiteInput } from '@/components/ui/SiteInput'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { SiteSelect } from '@/components/ui/SiteSelect'
import { createClient } from '@/lib/supabase/server'
import { EmojiText } from '@/components/social/EmojiText'
import { AdminPostActions } from '@/components/admin/AdminPostActions'
import { Search } from 'lucide-react'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

const TYPES = ['text', 'pick', 'parlay', 'poll', 'analysis', 'reel']
const SORTS: Record<string, { column: string; ascending: boolean }> = {
  newest: { column: 'created_at', ascending: false },
  oldest: { column: 'created_at', ascending: true },
  most_liked: { column: 'reaction_count', ascending: false },
  most_commented: { column: 'comment_count', ascending: false },
}

export default async function AdminPostsPage({
  searchParams,
}: { searchParams: Promise<{ q?: string; type?: string; from?: string; to?: string; sort?: string }> }) {
  const { q, type, from, to, sort = 'newest' } = await searchParams
  const supabase = await createClient()

  // Author search needs a two-step lookup (not a single .or() across a
  // joined table) — search users by handle first, then filter posts by
  // those author_ids, since PostgREST can't .ilike() through an embed.
  let authorIds: string[] | null = null
  if (q) {
    const { data: matchedUsers } = await supabase
      .from('users').select('id')
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
    authorIds = (matchedUsers ?? []).map(u => u.id)
  }

  let query = supabase
    .from('posts')
    .select('id, content, post_type, sport, visibility, reaction_count, comment_count, repost_count, created_at, author:users!posts_author_id_fkey(username, display_name)')
    .limit(100)

  if (q && authorIds) {
    const idList = authorIds.length ? authorIds.join(',') : '00000000-0000-0000-0000-000000000000'
    query = query.or(`content.ilike.%${q}%,author_id.in.(${idList})`)
  }
  if (type) query = query.eq('post_type', type)
  if (from) query = query.gte('created_at', from)
  if (to) query = query.lte('created_at', `${to}T23:59:59`)

  const { column, ascending } = SORTS[sort] ?? SORTS.newest
  query = query.order(column, { ascending })

  const { data: posts } = await query

  const qs = (overrides: Record<string, string | undefined>) => {
    const params = new URLSearchParams()
    const merged = { q, type, from, to, sort, ...overrides }
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v)
    const s = params.toString()
    return s ? `?${s}` : ''
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-[var(--text-1)]">Manage Posts</h1>
        <span className="text-sm text-[var(--text-3)]">{posts?.length ?? 0} results{(posts?.length ?? 0) === 100 ? ' (capped, narrow your filters)' : ''}</span>
      </div>

      {/* Filters */}
      <form className="flex flex-wrap items-end gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <label className="block text-[12px] font-bold text-[var(--text-3)] uppercase tracking-wider mb-1">Search</label>
          <Search size={14} className="absolute left-3 top-1/2 mt-1 -translate-y-1/2 text-[var(--text-3)]" />
          <SiteInput aria-label="Search" name="q" defaultValue={q} placeholder="Author or content…"
            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl pl-9 pr-4 py-2 text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" />
        </div>
        <div>
          <label className="block text-[12px] font-bold text-[var(--text-3)] uppercase tracking-wider mb-1">From</label>
          <input aria-label="From" type="date" name="from" defaultValue={from}
            className={workspaceFields.nativeField + " ss-native-field " + ("bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]")} />
        </div>
        <div>
          <label className="block text-[12px] font-bold text-[var(--text-3)] uppercase tracking-wider mb-1">To</label>
          <input aria-label="To" type="date" name="to" defaultValue={to}
            className={workspaceFields.nativeField + " ss-native-field " + ("bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]")} />
        </div>
        <div>
          <label className="block text-[12px] font-bold text-[var(--text-3)] uppercase tracking-wider mb-1">Sort</label>
          <SiteSelect aria-label="Sort" name="sort" defaultValue={String(sort)} className="bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-sm text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--green)_50%,transparent)]" options={[{ value: String("newest"), label: ("Newest first").trim() }, { value: String("oldest"), label: ("Oldest first").trim() }, { value: String("most_liked"), label: ("Most liked").trim() }, { value: String("most_commented"), label: ("Most commented").trim() }]}/>
        </div>
        {type && <input type="hidden" name="type" value={type} />}
        <WorkspaceButton variant="plain" type="submit" className="bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text-1)] text-sm font-bold px-4 py-2 rounded-xl transition-colors">
          Apply
        </WorkspaceButton>
        {(q || from || to || type || sort !== 'newest') && (
          <Link href="/admin/content/posts" className="text-xs font-bold text-[var(--text-3)] hover:text-[var(--text-1)] px-2 py-2">Clear</Link>
        )}
      </form>

      <div className="flex flex-wrap gap-1 mb-4">
        <Link href={qs({ type: undefined })}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${!type ? 'bg-[var(--surface-2)] text-[var(--text-1)]' : 'text-[var(--text-3)] hover:text-[var(--text-1)] hover:bg-[color-mix(in_srgb,var(--surface-2)_60%,transparent)]'}`}>
          All types
        </Link>
        {TYPES.map(t => (
          <Link key={t} href={qs({ type: t })}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${type === t ? 'bg-[var(--surface-2)] text-[var(--text-1)]' : 'text-[var(--text-3)] hover:text-[var(--text-1)] hover:bg-[color-mix(in_srgb,var(--surface-2)_60%,transparent)]'}`}>
            {t}
          </Link>
        ))}
      </div>

      <div role="region" tabIndex={0} aria-label="Published posts, scroll for all columns" className="ss-table-region bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[var(--border)]">
            <tr className="text-left">
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Author</th>
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Content</th>
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Type</th>
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Engagement</th>
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Date</th>
              <th className="px-4 py-3 text-xs font-bold text-[var(--text-3)]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {(posts ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-[var(--text-3)] text-sm">No posts match these filters</td></tr>
            )}
            {(posts ?? []).map((p: any) => (
              <tr key={p.id} className="hover:bg-[color-mix(in_srgb,var(--surface-2)_40%,transparent)] transition-colors">
                <td className="px-4 py-3 text-xs text-[var(--text-2)]">
                  {p.author?.username ? (
                    <Link href={`/profile/${p.author.username}`} className="hover:text-[var(--text-1)] hover:underline" target="_blank">@{p.author.username}</Link>
                  ) : '—'}
                </td>
                <td className="px-4 py-3 text-sm text-[var(--text-2)] max-w-xs">
                  <Link href={`/posts/${p.id}`} target="_blank" className="hover:underline">
                    <p className="line-clamp-2">{p.content ? <EmojiText text={p.content} /> : <span className="text-[var(--text-3)] italic">(no text)</span>}</p>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span className="text-[12px] font-bold bg-[var(--surface-2)] text-[var(--text-2)] px-2 py-0.5 rounded-full">
                    {p.post_type}{p.sport ? ` · ${p.sport}` : ''}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-[var(--text-3)]">
                  ❤️ {p.reaction_count} · 💬 {p.comment_count} · 🔁 {p.repost_count}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--text-3)]">{new Date(p.created_at).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <AdminPostActions postId={p.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
