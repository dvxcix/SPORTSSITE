'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { CheckCircle, Trash2 } from 'lucide-react'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { AdminActionMenu } from './AdminActionMenu'

export function AdminPageActions({ pageId, isVerified }: { pageId: string; isVerified: boolean }) {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const { confirm, notify } = useFeedback()

  async function verify() {
    setLoading(true)
    const { error } = await supabase.from('pages').update({ is_verified: !isVerified }).eq('id', pageId)
    setLoading(false)
    if (error) { notify({ title: 'Update failed', message: error.message, tone: 'error' }); return }
    router.refresh()
  }

  async function del() {
    if (!await confirm({ title: 'Delete page?', message: 'This community page will be permanently removed.', confirmLabel: 'Delete page', tone: 'error' })) return
    setLoading(true)
    const { error } = await supabase.from('pages').delete().eq('id', pageId)
    setLoading(false)
    if (error) { notify({ title: 'Delete failed', message: error.message, tone: 'error' }); return }
    router.refresh()
  }

  return <AdminActionMenu label="Page actions" disabled={loading} actions={[
    { label: isVerified ? 'Remove page verification' : 'Verify page', icon: <CheckCircle size={15} aria-hidden="true"/>, onSelect: verify },
    { label: 'Delete page', icon: <Trash2 size={15} aria-hidden="true"/>, onSelect: del, destructive: true },
  ]}/>
}
