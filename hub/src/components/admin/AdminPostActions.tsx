'use client'

import { Pressable } from '@/components/ui/Pressable'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useFeedback } from '@/components/ui/FeedbackProvider'

export function AdminPostActions({ postId }: { postId: string }) {
  const [loading, setLoading] = useState(false)
  const supabase = createClient()
  const router = useRouter()
  const { confirm, notify } = useFeedback()

  async function deletePost() {
    if (!await confirm({ title: 'Delete post?', message: 'This post and its discussion will be permanently removed.', confirmLabel: 'Delete post', tone: 'error' })) return
    setLoading(true)
    const { error } = await supabase.from('posts').delete().eq('id', postId)
    setLoading(false)
    if (error) { notify({ title: 'Delete failed', message: error.message, tone: 'error' }); return }
    router.refresh()
  }

  return (
    <Pressable onClick={deletePost} disabled={loading}
      className="text-[12px] font-bold px-2 py-1 rounded-lg bg-[color-mix(in_srgb,var(--red)_10%,transparent)] text-[var(--red)] hover:bg-[color-mix(in_srgb,var(--red)_20%,transparent)] transition-colors disabled:opacity-40">
      Delete
    </Pressable>
  )
}
