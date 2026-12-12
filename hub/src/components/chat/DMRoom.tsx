'use client'

import { scrollMessagePane } from '@/lib/messageScroll'

import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { ChatAttachment } from './ChatAttachment'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { ArrowDown, ArrowLeft, Ellipsis, Forward, Image as ImageIcon, LockKeyhole, Pencil, Pin, Reply, Search, Send, Sparkles, Trash2, X } from 'lucide-react'
import { EmojiPicker } from '@/components/social/EmojiPicker'
import { notify } from '@/lib/notify'
import { BlockUserButton } from '@/components/social/BlockUserButton'
import { MemberAvatar } from '@/components/social/MemberAvatar'
import { LinkifiedText } from '@/components/social/LinkifiedText'
import { EmojiText } from '@/components/social/EmojiText'
import { uploadMedia } from '@/lib/uploadMedia'
import { GifPicker } from '@/components/social/GifPicker'
import { MessageReactionBar } from '@/components/chat/MessageReactionBar'
import { useMessageInteractionState } from '@/components/chat/useMessageInteractionState'
import { DMConversationTools, type DMToolMode } from '@/components/chat/DMConversationTools'
import { loadDmHistory } from '@/lib/conversationHistory'
import { useMessageDraft } from '@/components/chat/useMessageDraft'
import { useMessageRecovery } from '@/components/chat/useMessageRecovery'
import { UnsentDrafts } from '@/components/chat/UnsentDrafts'
import { messageSequence } from './messageSequence'
import journey from '@/components/social/MemberJourney.module.css'
import { Button } from '@/components/ui/button'
import { Pressable } from '@/components/ui/Pressable'

interface DMRoomProps {
  partner: { id: string; username: string; display_name?: string; avatar_url?: string; avatar_ring_style?: import('@/lib/avatarStyles').MemberRingStyle; avatar_ring_color?: string; is_verified?: boolean }
  currentUserId: string
  initialMessages: DMMessage[]
  initialPinnedMessageIds?: string[]
}

export type DMMessage = {
  id: string
  content: string
  created_at: string
  sender_id: string
  reply_to_id?: string | null
  sender?: { username?: string; display_name?: string; avatar_url?: string; avatar_ring_style?: import('@/lib/avatarStyles').MemberRingStyle; avatar_ring_color?: string } | null
  reply_to?: Pick<DMMessage, 'id' | 'content' | 'sender_id'> | null
  media_urls?: string[] | null
  edited_at?: string | null
  is_deleted?: boolean
  forwarded_from_id?: string | null
}

export function DMRoom({ partner, currentUserId, initialMessages, initialPinnedMessageIds = [] }: DMRoomProps) {
  const [messages, setMessages] = useState(initialMessages)
  const { text, setText, snapshot, clearSubmitted, retainFailed, unsent, insertUnsent } = useMessageDraft()
  const sendLock = useRef(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [replyingTo, setReplyingTo] = useState<DMMessage | null>(null)
  const [editingMessage, setEditingMessage] = useState<DMMessage | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [atBottom, setAtBottom] = useState(true)
  const [unseenCount, setUnseenCount] = useState(0)
  const [toolMode, setToolMode] = useState<DMToolMode | null>(null)
  const [pinnedMessageIds, setPinnedMessageIds] = useState(() => new Set(initialPinnedMessageIds))
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const textInputRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const atBottomRef = useRef(true)
  const supabase = useMemo(() => createClient(), [])
  const load = useCallback((signal: AbortSignal) => loadDmHistory(supabase, currentUserId, partner.id, signal), [supabase, currentUserId, partner.id])
  const { connectionError, recover, setConnectionError } = useMessageRecovery({ messages, setMessages, load, scope: partner.id })
  const messageIds = useMemo(() => messages.map(message => message.id), [messages])
  const { reactions, typingUsers, partnerLastReadAt, notifyTyping, toggleReaction, markRead } = useMessageInteractionState({
    contextKey: `dm:${[currentUserId, partner.id].sort().join(':')}`,
    contextType: 'dm',
    currentUserId,
    partnerId: partner.id,
    messageIds,
  })

  function insertAtCursor(insertion: string) {
    const el = textInputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = text.slice(0, start) + insertion + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + insertion.length, start + insertion.length)
    })
  }

  useEffect(() => {
    if (atBottom) scrollMessagePane(scrollRef.current, undefined, 'smooth')
  }, [atBottom, messages])

  useEffect(() => {
    if (atBottom) void markRead(messages.at(-1)?.id)
  }, [atBottom, markRead, messages])

  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollMessagePane(scrollRef.current))
    void supabase.from('notifications').update({ read: true })
      .eq('user_id', currentUserId).eq('actor_id', partner.id).eq('type', 'message').eq('read', false)
      .then(() => {}, () => {})
    return () => cancelAnimationFrame(frame)
  }, [currentUserId, partner.id, supabase])

  useEffect(() => {
    let active = true
    const channel = supabase.channel(`dm-${[currentUserId, partner.id].sort().join('-')}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
        filter: `dm_recipient_id=eq.${currentUserId}`,
      }, async (payload) => {
        const incoming = payload.new as DMMessage
        if (!active || incoming.sender_id !== partner.id) return
        setMessages(current => current.some(message => message.id === incoming.id) ? current : [...current, incoming].sort((a,b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)))
        const { data } = await supabase.from('users').select('username, display_name, avatar_url, avatar_ring_style, avatar_ring_color').eq('id', incoming.sender_id).single()
        if (!active) return
        setMessages(current => current.map(message => message.id === incoming.id ? { ...message, sender: data ?? message.sender } : message))
        if (!atBottomRef.current) setUnseenCount(count => count + 1)
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, payload => {
        const updated = payload.new as DMMessage
        if (updated.sender_id !== currentUserId && updated.sender_id !== partner.id) return
        setMessages(current => current.map(message => message.id === updated.id ? { ...message, ...updated } : message))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, payload => {
        const removed = payload.old as Pick<DMMessage, 'id'>
        setMessages(current => current.filter(message => message.id !== removed.id))
      })
      .subscribe(status => {
        if (active && status === 'SUBSCRIBED') void recover()
        if (active && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) setConnectionError(true)
      })
    return () => { active = false; void supabase.removeChannel(channel) }
  }, [currentUserId, partner.id, supabase, recover, setConnectionError])

  function handleScroll() {
    const viewport = scrollRef.current
    if (!viewport) return
    const nextAtBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80
    atBottomRef.current = nextAtBottom
    setAtBottom(nextAtBottom)
    if (nextAtBottom) setUnseenCount(0)
  }

  function jumpToLatest() {
    scrollMessagePane(scrollRef.current, undefined, 'smooth')
    atBottomRef.current = true
    setAtBottom(true)
    setUnseenCount(0)
  }

  function jumpToMessage(messageId: string) {
    setToolMode(null)
    requestAnimationFrame(() => scrollMessagePane(scrollRef.current, document.getElementById(`message-${messageId}`), 'smooth'))
  }

  async function togglePin(messageId: string) {
    const wasPinned = pinnedMessageIds.has(messageId)
    setPinnedMessageIds(current => {
      const next = new Set(current)
      if (wasPinned) next.delete(messageId)
      else next.add(messageId)
      return next
    })
    const request = wasPinned
      ? supabase.from('message_pins').delete().eq('user_id', currentUserId).eq('message_id', messageId)
      : supabase.from('message_pins').insert({ user_id: currentUserId, message_id: messageId })
    const { error: pinError } = await request
    if (pinError) {
      setPinnedMessageIds(current => {
        const next = new Set(current)
        if (wasPinned) next.add(messageId)
        else next.delete(messageId)
        return next
      })
      setError(wasPinned ? 'Message not unpinned. Try again.' : 'Message not pinned. Try again.')
    }
  }

  async function send() {
    if ((!text.trim() && !imageUrl) || sendLock.current || uploadingImage) return
    sendLock.current = true
    const submitted = snapshot()
    const draft = text
    setSending(true)
    setError('')
    const content = text.trim()
    let rollbackEdit = () => {}
    try {
      if (editingMessage) {
        const editedAt = new Date().toISOString()
        const original = messages.find(message => message.id === editingMessage.id) ?? editingMessage
        const optimistic = { ...original, content, edited_at: editedAt }
        setMessages(current => current.map(message => message.id === editingMessage.id ? optimistic : message))
        rollbackEdit = () => setMessages(current => current.map(message => message === optimistic ? original : message))
        const { error: editError } = await supabase.from('messages').update({ content, edited_at: editedAt }).eq('id', editingMessage.id).eq('sender_id', currentUserId)
        if (editError) {
          rollbackEdit()
          setError('Edit not saved. Try again.')
        } else {
          if (clearSubmitted(submitted)) setEditingMessage(null)
          else setEditingMessage({ ...editingMessage, content, edited_at: editedAt })
        }
        return
      }
      const { data, error: err } = await supabase.from('messages')
        .insert({ sender_id: currentUserId, dm_recipient_id: partner.id, content, message_type: imageUrl ? 'media' : 'text', reply_to_id: replyingTo?.id ?? null, media_urls: imageUrl ? [imageUrl] : [] })
        .select('id, content, created_at, sender_id, reply_to_id, media_urls')
        .single()
      if (err || !data) {
        retainFailed(submitted, draft)
        setError(err?.code === '42501' ? "Couldn't send that message — try again in a moment." : 'Message failed to send — please try again.')
        return
      }
      clearSubmitted(submitted)
      setImageUrl('')
      setReplyingTo(null)
      setMessages(current => current.some(message => message.id === data.id)
        ? current
        : [...current, { ...data, sender: null }])
      void supabase.from('dm_conversation_preferences').upsert({
        user_id: currentUserId,
        partner_id: partner.id,
        status: 'accepted',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,partner_id' })
        .then(() => {}, () => {})
      requestAnimationFrame(jumpToLatest)

      void Promise.resolve(supabase.from('users').select('username').eq('id', currentUserId).single()).then(({ data: me }) => notify(supabase, {
        userId: partner.id, actorId: currentUserId, type: 'message',
        message: 'sent you a message', link: me?.username ? `/messages/${me.username}` : null,
        targetId: currentUserId, targetType: 'user',
      })).catch(() => {})
    } catch {
      rollbackEdit()
      if (!editingMessage) retainFailed(submitted, draft)
      setError(editingMessage ? 'Edit not saved. Try again.' : 'Message failed to send — please try again.')
    } finally {
      sendLock.current = false
      setSending(false)
    }
  }

  function beginEdit(message: DMMessage) {
    if (sendLock.current) return
    setReplyingTo(null)
    setImageUrl('')
    setEditingMessage(message)
    setText(message.content || '')
    requestAnimationFrame(() => { textInputRef.current?.focus(); textInputRef.current?.setSelectionRange(message.content.length, message.content.length) })
  }

  async function deleteMessage(message: DMMessage) {
    if (message.sender_id !== currentUserId) return
    const original = messages.find(item => item.id === message.id) ?? message
    const optimistic = { ...original, content: '', media_urls: [], is_deleted: true }
    setMessages(current => current.map(item => item.id === message.id ? optimistic : item))
    try {
      const { error: deleteError } = await supabase.from('messages').update({ content: '', media_urls: [], is_deleted: true, edited_at: new Date().toISOString() }).eq('id', message.id).eq('sender_id', currentUserId)
      if (deleteError) throw deleteError
    } catch { setMessages(current => current.map(item => item === optimistic ? original : item)); setError('Message not deleted. Try again.') }
  }

  async function uploadImage(file: File) {
    setUploadingImage(true)
    setError('')
    try {
      const result = await uploadMedia(file, 'messages')
      if ('error' in result) setError(result.error)
      else setImageUrl(result.publicUrl)
    } catch {
      setError('Image upload failed. Try again.')
    } finally {
      setUploadingImage(false)
    }
  }

  return (
    <div className={`ss-dm-room ${journey.conversation}`}>
      {/* Header */}
      <div className="ss-dm-header">
        <Link href="/messages" className="ss-dm-back" aria-label="Back to messages">
          <ArrowLeft size={18} />
        </Link>
        <Link href={`/profile/${partner.username}`} className="ss-dm-partner">
          <MemberAvatar src={partner.avatar_url} name={partner.display_name || partner.username} size={40} ringStyle={partner.avatar_ring_style} ringColor={partner.avatar_ring_color} />
          <div>
            <h1>{partner.display_name || partner.username}</h1>
            <span>@{partner.username}</span>
          </div>
        </Link>
        <span className="ss-dm-private"><LockKeyhole size={11} /> Private</span>
        <Pressable type="button" className="ss-dm-header-action" onClick={() => setToolMode(current => current ? null : 'search')} aria-label="Conversation tools" aria-expanded={Boolean(toolMode)}><Search size={15} /></Pressable>
        <BlockUserButton
          currentUserId={currentUserId}
          targetUserId={partner.id}
          targetUsername={partner.username}
          initialBlocked={false}
          variant="button"
        />
      </div>
      {connectionError && <p role="status" className="ss-chat-connection-status">Connection interrupted. <Pressable type="button" onClick={() => void recover()}>Reconnect</Pressable></p>}
      {error && <p className="ss-dm-error" role="alert">{error}</p>}

      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="ss-dm-messages">
        <div className="ss-dm-thread-start"><Sparkles size={13} /><span>Your conversation with @{partner.username}</span></div>
        {messages.map((m, index) => {
          const isMe = m.sender_id === currentUserId
          const replyTarget = m.reply_to ?? messages.find(message => message.id === m.reply_to_id)
          return (
            <div id={`message-${m.id}`} key={m.id} data-sequence={messageSequence(messages, index)} className={`ss-dm-message ${isMe ? 'is-mine' : ''}`}>
              {!isMe && (
                <MemberAvatar src={partner.avatar_url} name={partner.display_name || partner.username} size={28} ringStyle={partner.avatar_ring_style} ringColor={partner.avatar_ring_color} />
              )}
              <div className="ss-dm-bubble-wrap">
                {replyTarget && <Pressable type="button" className="ss-dm-reply-context" onClick={() => scrollMessagePane(scrollRef.current, document.getElementById(`message-${replyTarget.id}`), 'smooth')}><Reply size={10}/><span>{replyTarget.sender_id === currentUserId ? 'You' : partner.display_name || partner.username}</span><p><EmojiText text={replyTarget.content || ''} /></p></Pressable>}
                {m.forwarded_from_id ? <span className="ss-dm-forwarded"><Forward size={10}/> Forwarded</span> : null}<div className={`ss-dm-bubble ${m.is_deleted ? 'is-deleted' : ''}`}>{m.is_deleted ? 'Message deleted' : <><LinkifiedText text={m.content || ''} />{m.edited_at ? <small className="ss-chat-edited">edited</small> : null}</>}</div>
                {!m.is_deleted && m.media_urls?.[0] && <ChatAttachment src={m.media_urls[0]} alt="Message attachment" className="ss-dm-media"/>}
                <MessageReactionBar reactions={reactions[m.id]} disabled={m.is_deleted} showPicker={false} onToggle={emoji => void toggleReaction(m.id, emoji)}/>
                <div className="ss-dm-message-meta"><time>{new Date(m.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</time>{isMe && partnerLastReadAt && new Date(partnerLastReadAt) >= new Date(m.created_at) ? <span className="ss-dm-seen">Seen</span> : null}{!m.is_deleted ? <><Pressable type="button" onClick={() => { setEditingMessage(null); setReplyingTo(m); textInputRef.current?.focus() }} disabled={sending} aria-label="Reply to message"><Reply size={11}/> Reply</Pressable><details className="ss-dm-message-actions"><summary aria-label="More message actions"><Ellipsis size={16}/></summary><div><EmojiPicker onSelect={emoji => void toggleReaction(m.id, emoji)}/><Pressable type="button" onClick={() => void togglePin(m.id)} aria-pressed={pinnedMessageIds.has(m.id)} aria-label={pinnedMessageIds.has(m.id) ? 'Unpin message' : 'Pin message'}><Pin size={13}/> {pinnedMessageIds.has(m.id) ? 'Pinned' : 'Pin'}</Pressable><Link href={`/messages/new?forward=${m.id}`} aria-label="Forward message"><Forward size={13}/> Forward</Link>{isMe ? <><Pressable type="button" onClick={() => beginEdit(m)} disabled={sending} aria-label="Edit message"><Pencil size={13}/> Edit</Pressable><Pressable type="button" className="is-danger" disabled={sending} onClick={() => void deleteMessage(m)} aria-label="Delete message"><Trash2 size={13}/> Delete</Pressable></> : null}</div></details></> : null}</div>
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
      {typingUsers.length > 0 && <div className="ss-chat-typing" role="status"><i/><i/><i/><span>{partner.display_name || partner.username} is typing</span></div>}

      {!atBottom && <Pressable type="button" className="ss-dm-new" onClick={jumpToLatest}><ArrowDown size={14}/>{unseenCount ? `${unseenCount} new` : 'Latest'}</Pressable>}

      {/* Input */}
      <div className="ss-dm-composer">
        <UnsentDrafts drafts={unsent} disabled={text.length >= 999} onInsert={insertUnsent}/>
        {editingMessage ? <div className="ss-dm-replying is-editing"><Pencil size={12}/><div><span>Editing message</span><p>Save changes with Enter</p></div><Pressable type="button" onClick={() => { setEditingMessage(null); setText('') }} disabled={sending} aria-label="Cancel edit"><X size={14}/></Pressable></div> : replyingTo ? <div className="ss-dm-replying"><Reply size={12}/><div><span>Replying to {replyingTo.sender_id === currentUserId ? 'yourself' : partner.display_name || partner.username}</span><p><EmojiText text={replyingTo.content || ''} /></p></div><Pressable type="button" onClick={() => setReplyingTo(null)} disabled={sending} aria-label="Cancel reply"><X size={14}/></Pressable></div> : null}
        {imageUrl && <div className="ss-chat-media-preview"><ChatAttachment src={imageUrl} alt="Upload preview"/><Pressable type="button" onClick={() => setImageUrl('')} disabled={sending} aria-label="Remove image"><X size={13}/></Pressable></div>}
        <div className="ss-dm-composer-row">
          <textarea
            ref={textInputRef}
            value={text}
            onChange={e => { setText(e.target.value); notifyTyping(); if (error) setError('') }}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), send())}
            placeholder={editingMessage ? 'Edit message' : `Message @${partner.username}…`}
            className="ss-dm-input"
            rows={1}
            maxLength={1000}
            aria-label={`Message ${partner.display_name || partner.username}`}
          />
          <input ref={imageInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void uploadImage(file); event.target.value = '' }}/>
          <Button type="button" variant="ghost" size="icon" className="ss-chat-attach" onClick={() => imageInputRef.current?.click()} disabled={sending || uploadingImage} aria-label="Attach image"><ImageIcon size={16}/></Button>
          <EmojiPicker onSelect={insertAtCursor} />
          <GifPicker uploadKind="messages" disabled={sending || uploadingImage} onSelect={url => { if (!sendLock.current) setImageUrl(url) }}/>
          <Button type="button" size="icon" onClick={send} disabled={(!text.trim() && !imageUrl) || sending || uploadingImage}
            className="ss-dm-send" aria-label="Send message">
            <Send size={16} />
          </Button>
        </div>
      </div>
      {toolMode && <DMConversationTools mode={toolMode} messages={messages} pinnedMessageIds={pinnedMessageIds} onModeChange={setToolMode} onClose={() => setToolMode(null)} onJump={jumpToMessage} />}
    </div>
  )
}
