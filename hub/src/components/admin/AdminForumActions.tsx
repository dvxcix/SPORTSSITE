'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Pin, Lock, Trash2 } from 'lucide-react'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { AdminActionMenu } from './AdminActionMenu'

export function AdminForumActions({ threadId, isPinned, isLocked }: {
  threadId: string; isPinned: boolean; isLocked: boolean
}) {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const { confirm, notify } = useFeedback()

  async function act(update: Record<string, boolean>) {
    setLoading(true)
    const { error } = await supabase.from('forum_threads').update(update).eq('id', threadId)
    setLoading(false)
    if (error) { notify({ title: 'Update failed', message: error.message, tone: 'error' }); return }
    router.refresh()
  }

  async function del() {
    if (!await confirm({ title: 'Delete thread?', message: 'This thread and its replies will be permanently removed.', confirmLabel: 'Delete thread', tone: 'error' })) return
    setLoading(true)
    const { error } = await supabase.from('forum_threads').delete().eq('id', threadId)
    setLoading(false)
    if (error) { notify({ title: 'Delete failed', message: error.message, tone: 'error' }); return }
    router.refresh()
  }

  return <AdminActionMenu label="Thread actions" disabled={loading} actions={[
    { label: isPinned ? 'Unpin thread' : 'Pin thread', icon: <Pin size={15} aria-hidden="true"/>, onSelect: () => act({ is_pinned: !isPinned }) },
    { label: isLocked ? 'Unlock thread' : 'Lock thread', icon: <Lock size={15} aria-hidden="true"/>, onSelect: () => act({ is_locked: !isLocked }) },
    { label: 'Delete thread', icon: <Trash2 size={15} aria-hidden="true"/>, onSelect: del, destructive: true },
  ]}/>
}
