'use client'

import { useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, MessageCircle, Search, UserRoundPlus, X } from 'lucide-react'
import { PageState } from '@/components/layout/PageState'
import { MemberAvatar } from '@/components/social/MemberAvatar'
import { EmojiText } from '@/components/social/EmojiText'
import { createClient } from '@/lib/supabase/client'
import { GroupConversationInbox } from '@/components/chat/GroupConversationInbox'
import { Button } from '@/components/ui/button'
import { SiteInput } from '@/components/ui/SiteInput'
import { Pressable } from '@/components/ui/Pressable'

type Conversation = {
  id: string
  content: string
  createdAt: string
  unreadCount: number
  lastIsMine: boolean
  isRequest: boolean
  partner: {
    id: string
    username: string
    displayName: string | null
    avatarUrl: string | null
    avatarRingStyle: import('@/lib/avatarStyles').MemberRingStyle | null
    avatarRingColor: string | null
  }
}

export function MessageInbox({ conversations, currentUserId, groupConversations = [] }: { conversations: Conversation[]; currentUserId: string; groupConversations?: import('@/components/chat/GroupConversationInbox').GroupPreview[] }) {
  const [query, setQuery] = useState('')
  const [section, setSection] = useState<'inbox' | 'direct' | 'groups' | 'requests'>('inbox')
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set())
  const [acceptedIds, setAcceptedIds] = useState<Set<string>>(() => new Set())
  const [pendingStatuses, setPendingStatuses] = useState<Record<string, 'accepted' | 'declined'>>({})
  const pendingIds = useRef(new Set<string>())
  const tabId = useId()
  const [actionError, setActionError] = useState('')
  const supabase = useMemo(() => createClient(), [])
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return conversations.filter(conversation => {
      if (hiddenIds.has(conversation.id)) return false
      if (section === 'groups') return false
      const isRequest = conversation.isRequest && !acceptedIds.has(conversation.id)
      if ((section === 'requests') !== isRequest) return false
      if (!needle) return true
      return conversation.partner.username.toLocaleLowerCase().includes(needle)
        || conversation.partner.displayName?.toLocaleLowerCase().includes(needle)
        || conversation.content.toLocaleLowerCase().includes(needle)
    })
  }, [acceptedIds, conversations, hiddenIds, query, section])
  const requestCount = conversations.filter(conversation => conversation.isRequest && !hiddenIds.has(conversation.id) && !acceptedIds.has(conversation.id)).length
  const visibleGroups = section === 'inbox' || section === 'groups' ? groupConversations.filter(group => !query.trim() || [group.name, group.lastMessage, ...group.members.map(member => member.displayName || member.username)].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : []

  async function setRequestStatus(conversation: Conversation, status: 'accepted' | 'declined') {
    if (pendingIds.current.has(conversation.id)) return
    pendingIds.current.add(conversation.id)
    setPendingStatuses(current => ({ ...current, [conversation.id]: status }))
    setActionError('')
    try {
      const { error } = await supabase.from('dm_conversation_preferences').upsert({
        user_id: currentUserId, partner_id: conversation.partner.id, status, updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,partner_id' })
      if (error) throw error
      if (status === 'accepted') setAcceptedIds(current => new Set(current).add(conversation.id))
      else setHiddenIds(current => new Set(current).add(conversation.id))
    } catch {
      setActionError('Could not update the request. Try again.')
    } finally {
      pendingIds.current.delete(conversation.id)
      setPendingStatuses(current => { const next = { ...current }; delete next[conversation.id]; return next })
    }
  }

  return (
    <div className="ss-message-inbox">
      <div className="ss-message-sections" role="tablist" aria-label="Message sections" onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
        const current = buttons.findIndex(button => button === document.activeElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
        event.preventDefault(); buttons[next].focus(); buttons[next].click()
      }}>
        <Pressable type="button" role="tab" id={`${tabId}-inbox`} aria-controls={`${tabId}-panel`} aria-selected={section === 'inbox'} tabIndex={section === 'inbox' ? 0 : -1} onClick={() => setSection('inbox')}><MessageCircle size={13} aria-hidden="true"/> Inbox</Pressable>
        <Pressable type="button" role="tab" id={`${tabId}-direct`} aria-controls={`${tabId}-panel`} aria-selected={section === 'direct'} tabIndex={section === 'direct' ? 0 : -1} onClick={() => setSection('direct')}>Direct</Pressable>
        <Pressable type="button" role="tab" id={`${tabId}-groups`} aria-controls={`${tabId}-panel`} aria-selected={section === 'groups'} tabIndex={section === 'groups' ? 0 : -1} onClick={() => setSection('groups')}>Groups</Pressable>
        <Pressable type="button" role="tab" id={`${tabId}-requests`} aria-controls={`${tabId}-panel`} aria-selected={section === 'requests'} tabIndex={section === 'requests' ? 0 : -1} onClick={() => setSection('requests')}><UserRoundPlus size={13} aria-hidden="true"/> Requests{requestCount > 0 && <b>{requestCount > 9 ? '9+' : requestCount}</b>}</Pressable>
      </div>
      <div role="tabpanel" id={`${tabId}-panel`} aria-labelledby={`${tabId}-${section}`}>
      <SiteInput
        aria-label="Search conversations"
        value={query}
        onChange={event => setQuery(event.target.value)}
        label="Search conversations"
        placeholder="Name or message…"
        classNames={{ root: 'ss-message-search !w-auto !border-0 !bg-transparent !p-0 !shadow-none', field: 'h-[46px] min-h-[46px] bg-[var(--surface-2)]', input: 'min-h-11 text-[16px] sm:text-sm' }}
        leftIcon={<Search size={16} aria-hidden="true" />}
        rightIcon={query ? <Button type="button" variant="ghost" size="icon" onClick={() => setQuery('')} aria-label="Clear conversation search" className="min-h-11 min-w-11"><X size={16} aria-hidden="true" /></Button> : undefined}
      />
      {actionError && <p className="ss-message-request-error" role="alert">{actionError}</p>}

      {visibleGroups.length > 0 && <GroupConversationInbox conversations={visibleGroups}/>}
      {filtered.length === 0 && visibleGroups.length === 0 ? (
        <PageState
          compact
          title={query ? 'No matching conversations' : section === 'requests' ? 'No message requests' : section === 'groups' ? 'No group conversations yet' : 'No messages yet'}
          message={query ? 'Try another name or message.' : section === 'requests' ? 'New conversations from people you do not follow appear here.' : 'Start a conversation with another member.'}
          actionLabel={query ? 'Clear search' : section !== 'requests' ? 'New message' : undefined}
          actionHref={query || section === 'requests' ? undefined : '/messages/new'}
          onAction={query ? () => setQuery('') : undefined}
        />
      ) : (
        <div className="ss-conversation-list">
          {filtered.map(conversation => {
            const partner = conversation.partner
            return (
              <div key={conversation.id} className="ss-conversation-request-wrap" aria-busy={Boolean(pendingStatuses[conversation.id])}>
              <Link href={`/messages/${partner.username}`} className={`ss-conversation-row ${conversation.unreadCount ? 'is-unread' : ''}`}>
                <MemberAvatar src={partner.avatarUrl} name={partner.displayName || partner.username} size={46} ringStyle={partner.avatarRingStyle ?? undefined} ringColor={partner.avatarRingColor ?? undefined} />
                <div className="ss-conversation-copy">
                  <div><strong>{partner.displayName || partner.username}</strong><span>@{partner.username}</span></div>
                  <p>{conversation.lastIsMine ? 'You: ' : ''}<EmojiText text={conversation.content || 'Open conversation'} /></p>
                </div>
                <div className="ss-conversation-meta">
                  <span>
                  {new Date(conversation.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                  </span>
                  {conversation.unreadCount > 0 && <b className="ss-conversation-unread">{conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}</b>}
                  <ArrowUpRight size={14} />
                </div>
              </Link>
              {section === 'requests' && <div className="ss-message-request-actions"><Button type="button" disabled={Boolean(pendingStatuses[conversation.id])} onClick={() => void setRequestStatus(conversation, 'accepted')}><Check size={14} aria-hidden="true"/> {pendingStatuses[conversation.id] === 'accepted' ? 'Accepting…' : 'Accept'}</Button><Button type="button" variant="outline" disabled={Boolean(pendingStatuses[conversation.id])} onClick={() => void setRequestStatus(conversation, 'declined')}><X size={14} aria-hidden="true"/> {pendingStatuses[conversation.id] === 'declined' ? 'Declining…' : 'Decline'}</Button></div>}
              </div>
            )
          })}
        </div>
      )}
      </div>
    </div>
  )
}
