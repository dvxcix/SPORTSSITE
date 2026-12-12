'use client'

import { memberTone } from '@/lib/memberIdentity'

import { useId, useMemo, useState, useRef } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { uploadMedia } from '@/lib/uploadMedia'
import { useAuth } from '@/context/AuthContext'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { TrendingUp, Image as ImageIcon, X, BarChart2, Plus, Globe, Users, ChevronDown, MessageCircle, Microscope, EyeOff } from 'lucide-react'
import type { ComposedPick } from './PickComposer'
import { combineOdds, calcPayout, fmtUsd } from '@slipsurge/core/parlayCalc'
import { Tooltip } from '@/components/ui/tooltip-card'
import { notifyMentions } from '@/lib/mentions'
import { EmojiPicker } from './EmojiPicker'
import { GifPicker } from './GifPicker'
import { sportLogoUrl } from '@/lib/sportLogos'
import { MentionInput } from './MentionInput'
import { MemberAvatar } from './MemberAvatar'
import { SafeImage } from '@/components/ui/SafeImage'
import Link from 'next/link'
import { FloatingSurface } from '@/components/ui/FloatingSurface'
import journey from './MemberJourney.module.css'
import { Button } from '@/components/ui/button'
import { Pressable } from '@/components/ui/Pressable'

const SPORTS = ['MLB', 'NFL', 'NBA', 'NHL', 'Soccer', 'MMA', 'CFB', 'CBB']
const PickComposer = dynamic(() => import('./PickComposer').then(module => module.PickComposer), { loading: () => <div className="ss-pick-builder-loading" role="status">Opening pick builder…</div> })

interface FeedComposerProps {
  compact?: boolean
  initialMode?: 'take' | 'pick' | 'poll' | 'research'
  onPost?: () => void
  groupId?: string
  groupAudience?: 'members' | 'public'
  pageId?: string
  preferredSport?: 'MLB' | 'NFL' | 'NBA'
  initialGameId?: string
  openPickBuilder?: boolean
}

export function FeedComposer({ onPost, groupId, groupAudience, pageId, preferredSport, initialGameId, openPickBuilder = false, compact = false, initialMode = 'take' }: FeedComposerProps) {
  const router=useRouter()
  const { user, profile, loading: authLoading, authUnavailable } = useAuth()
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const [content, setContent] = useState('')
  const [editor, setEditor] = useState<'prompt' | 'writing' | 'tools'>(compact && !openPickBuilder && initialMode === 'take' ? 'prompt' : 'tools')
  const expanded = editor !== 'prompt'
  const [composerMode, setComposerMode] = useState<'take' | 'pick' | 'poll' | 'research'>(openPickBuilder ? 'pick' : initialMode)
  const [showPickForm, setShowPickForm] = useState(openPickBuilder || initialMode === 'pick')
  const [showPollForm, setShowPollForm] = useState(initialMode === 'poll')
  const [selectedSport, setSport] = useState(() => preferredSport === 'MLB' && !mlbAccess ? 'NFL' : preferredSport ?? profile?.favorite_sports?.find((value: string) => SPORTS.includes(value) && (mlbAccess || value !== 'MLB')) ?? 'NFL')
  const sport = selectedSport === 'MLB' && !mlbAccess ? 'NFL' : selectedSport
  const [legs, setLegs] = useState<ComposedPick[]>([])
  const [wager, setWager] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])
  const [pollDuration, setPollDuration] = useState('24')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [visibility, setVisibility] = useState<'public' | 'followers'>('public')
  const [visibilityOpen, setVisibilityOpen] = useState(false)
  const [isSpoiler, setIsSpoiler] = useState(false)
  const [sportOpen, setSportOpen] = useState(false)
  const supabase = useMemo(() => createClient(), [])
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const sportMenuRef = useRef<HTMLDivElement>(null)
  const visibilityMenuRef = useRef<HTMLDivElement>(null)
  const modePanelId = useId()

  function activateMode(mode: 'take' | 'pick' | 'poll' | 'research') {
    setEditor('tools')
    setComposerMode(mode)
    setShowPickForm(mode === 'pick')
    setShowPollForm(mode === 'poll')
  }

  async function uploadImage(file: File) {
    if (!user) return
    setError('')
    setUploadingImage(true)
    try {
      const result = await uploadMedia(file, 'posts')
      if ('error' in result) { setError(result.error); return }
      setImageUrl(result.publicUrl)
    } catch {
      setError('Image upload failed. Try again.')
    } finally {
      setUploadingImage(false)
    }
  }

  function insertAtCursor(insertion: string) {
    const el = textareaRef.current
    const start = el?.selectionStart ?? content.length
    const end = el?.selectionEnd ?? content.length
    const next = content.slice(0, start) + insertion + content.slice(end)
    setContent(next)
    // Restore focus + caret position after the inserted text — without
    // this the cursor jumps to the end of the textarea on every insert.
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + insertion.length, start + insertion.length)
    })
  }

  if (authLoading) return <div className="ss-composer-loading" role="status" aria-label="Preparing the composer" aria-busy="true"><span aria-hidden="true" /><div aria-hidden="true"><i /><i /><i /></div><p className="sr-only">Preparing the composer…</p></div>
  if (authUnavailable || user && !profile) return <div className="ss-composer-account-error" role="status"><p>Your account could not be loaded.</p><Pressable type="button" onClick={() => window.location.reload()}>Try again</Pressable></div>
  if (!user || !profile) {
    return (
      <div className="ss-feed-composer ss-feed-composer-signed-out">
        <p>Read the conversation. Join when you’re ready to add your take.</p>
        <div><Link href="/auth/register?next=%2Ffeed">Create free account</Link><Link href="/auth/login?next=%2Ffeed">Sign in</Link></div>
      </div>
    )
  }

  async function handlePost() {
    const validPoll = showPollForm && pollOptions.filter(option => option.trim()).length >= 2
    const validPick = showPickForm && legs.length > 0
    if ((!content.trim() && !imageUrl && !validPoll && !validPick) || !user) return
    setPosting(true)
    setError('')

    try {

    const hasPick = showPickForm && legs.length > 0
    const wagerNum = parseFloat(wager)
    const hasWager = !isNaN(wagerNum) && wagerNum > 0

    // Picks/parlays go through a server route instead of a direct client
    // insert — it re-validates every leg against its league's live status
    // before allowing the post to exist at all. A client-side-only check
    // here would just be UX, not enforcement (trivially bypassed from
    // devtools), and "real graded records" doesn't mean anything if a pick
    // can be posted after the game's already started.
    if (hasPick) {
      const res = await fetch('/api/posts/pick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          legs,
          sport: legs[0]?.sport,
          wager: hasWager ? wagerNum : null,
          imageUrl: imageUrl || null,
          visibility: groupAudience === 'members' ? 'public' : visibility,
          groupId: groupId ?? null,
          pageId: pageId ?? null,
          isSpoiler,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error ?? 'Failed to post. Try again.')
        setPosting(false)
        return
      }
      if (data?.picksTracked === false) {
        setError('Posted, but your pick couldn’t be tracked for grading — it won’t show a result.')
      }
      setContent(''); setLegs([]); setWager(''); setImageUrl(''); setIsSpoiler(false)
      setShowPickForm(false); setComposerMode('take'); setPosting(false)
      if (compact && data?.picksTracked !== false) setEditor('prompt')
      if(onPost)onPost();else router.refresh()
      return
    }

    let pollData = null
    if (showPollForm && pollOptions.filter(o => o.trim()).length >= 2) {
      const opts = pollOptions.filter(o => o.trim())
      pollData = {
        options: opts.map(o => ({ text: o.trim(), votes: 0 })),
        ends_at: new Date(Date.now() + parseInt(pollDuration) * 60 * 60 * 1000).toISOString(),
      }
    }

    const { data: post, error: err } = await supabase.from('posts').insert({
      author_id: user.id,
      content: content.trim(),
      post_type: pollData ? 'poll' : composerMode === 'research' ? 'analysis' : 'text',
      sport: sport || null,
      pick_data: null,
      poll_data: pollData,
      media_urls: imageUrl ? [imageUrl] : [],
      visibility: groupAudience === 'members' ? 'public' : visibility,
      group_id: groupId ?? null,
      page_id: pageId ?? null,
      is_spoiler: isSpoiler,
    }).select('id').single()

    if (err) {
      setError('Failed to post. Please try again.')
      setPosting(false)
      return
    }

    await notifyMentions(supabase, user.id, content, `/posts/${post.id}`, post.id, 'a post')

    setContent('')
    setPollOptions(['', ''])
    setImageUrl('')
    setIsSpoiler(false)
    setShowPollForm(false)
    setComposerMode('take')
    setPosting(false)
    if (compact) setEditor('prompt')
    if(onPost)onPost();else router.refresh()
    } catch {
      setError('Failed to post. Try again.')
      setPosting(false)
    }
  }

  const charLimit = 500
  const remaining = charLimit - content.length
  return (
    <div className={`ss-feed-composer ${journey.composer}`} data-compact={!expanded}>
      <div className="ss-feed-composer-layout">
        <MemberAvatar src={profile.avatar_url} name={profile.display_name || profile.username || 'Member'} size={40} tone={memberTone(profile)}
          ringStyle={profile.avatar_ring_style} ringColor={profile.avatar_ring_color} />

        <div className="ss-feed-composer-main">
          <div className="ss-composer-modes" role="tablist" aria-label="Post type" onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
            const current = buttons.findIndex(button => button === document.activeElement)
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
            event.preventDefault(); buttons[next].focus(); buttons[next].click()
          }}>
            {([
              { key: 'take', label: 'Take', icon: <MessageCircle size={13} /> },
              { key: 'pick', label: 'Pick', icon: <TrendingUp size={13} /> },
              { key: 'poll', label: 'Poll', icon: <BarChart2 size={13} /> },
              { key: 'research', label: 'Research', icon: <Microscope size={13} /> },
            ] as const).map(option => (
              <Pressable key={option.key} type="button" role="tab" id={`${modePanelId}-${option.key}`} aria-controls={modePanelId} aria-selected={composerMode === option.key} tabIndex={composerMode === option.key ? 0 : -1}
                className={composerMode === option.key ? 'is-active' : ''}
                onClick={() => activateMode(option.key)}>{option.icon}<span>{option.label}</span></Pressable>
            ))}
          </div>
          <div role="tabpanel" id={modePanelId} aria-labelledby={`${modePanelId}-${composerMode}`}>
          {!expanded && (
            <Pressable
              type="button"
              className={journey.composePrompt}
              aria-label="Write a post or add media"
              onClick={() => setEditor('writing')}
            >
              <span>What are you seeing?</span><ImageIcon size={18} aria-hidden="true" />
            </Pressable>
          )}
          {expanded && <>
          <MentionInput
            autoFocus={editor === 'writing'}
            ref={textareaRef}
            value={content}
            onValueChange={setContent}
            currentUserId={user.id}
            placeholder={composerMode === 'pick' ? 'Add your read on this pick…' : composerMode === 'poll' ? 'Ask the community…' : composerMode === 'research' ? 'Share your research…' : 'What are you seeing?'}
            maxLength={charLimit}
            aria-label="Post text"
            rows={content.length > 80 ? 3 : 1}
            style={{
              width: '100%', background: 'transparent',
              color: 'var(--text-1)', fontSize: 15, lineHeight: 1.55,
              border: 'none', outline: 'none', resize: 'none',
              fontFamily: 'inherit', caretColor: 'var(--accent)',
            }}
          />

          <div className="ss-composer-options">
          {/* The structured pick flow owns its sport selector while open. */}
          {!showPickForm && (
            <div className="ss-composer-sport-wrap" ref={sportMenuRef}>
              <Pressable type="button" className="ss-composer-sport-trigger" aria-expanded={sportOpen} onClick={() => setSportOpen(value => !value)}>
                {sportLogoUrl(sport) ? <SafeImage src={sportLogoUrl(sport)} alt="" /> : null}
                <span>{sport}</span><ChevronDown size={12} />
              </Pressable>
              <FloatingSurface open={sportOpen} anchorRef={sportMenuRef} onClose={() => setSportOpen(false)} className="ss-composer-sport-menu" width={240} mobileSheet role="menu" ariaLabel="Choose a sport">
                  {SPORTS.filter(option => mlbAccess || option !== 'MLB').map(option => {
                    const logo = sportLogoUrl(option)
                    return <Pressable key={option} type="button" role="menuitemradio" aria-checked={sport === option} onClick={() => { setSport(option); setSportOpen(false) }}>
                      {logo ? <SafeImage src={logo} alt="" /> : <span className="ss-composer-sport-fallback">{option.slice(0, 1)}</span>}
                      <span>{option}</span>{sport === option ? <span className="ss-composer-sport-check">✓</span> : null}
                    </Pressable>
                  })}
              </FloatingSurface>
            </div>
          )}

              {groupAudience === 'members' ? <span className="ss-composer-visibility-trigger"><Users size={11}/> Members</span> : <div className="ss-composer-visibility" ref={visibilityMenuRef}>
                <Pressable
                  type="button"
                  onClick={() => setVisibilityOpen(v => !v)}
                  className="ss-composer-visibility-trigger"
                  aria-label={`Post audience: ${visibility === 'public' ? 'Public' : 'Followers'}`} aria-expanded={visibilityOpen} aria-haspopup="menu"
                >
                  {visibility === 'public' ? <Globe size={11} /> : <Users size={11} />}
                  <span className="hidden sm:inline">{visibility === 'public' ? 'Public' : 'Followers'}</span>
                  <ChevronDown size={11} />
                </Pressable>
                <FloatingSurface open={visibilityOpen} anchorRef={visibilityMenuRef} onClose={() => setVisibilityOpen(false)} className="ss-composer-visibility-menu" width={180} role="menu" ariaLabel="Choose post audience">
                    {([
                      { key: 'public' as const, icon: <Globe size={12} />, label: 'Public', desc: 'Anyone can see this' },
                      { key: 'followers' as const, icon: <Users size={12} />, label: 'Followers', desc: 'Only your followers' },
                    ]).map(opt => (
                      <Pressable
                        key={opt.key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={visibility === opt.key}
                        onClick={() => { setVisibility(opt.key); setVisibilityOpen(false) }}
                        data-active={visibility === opt.key}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </Pressable>
                    ))}
                </FloatingSurface>
              </div>}
          </div>

          {/* Structured pick form with same-sport and same-book parlay legs. */}
          {showPickForm && (
            <>
              <PickComposer
                initialSport={sport === 'NBA' ? 'NBA' : sport === 'MLB' && mlbAccess ? 'MLB' : 'NFL'}
                mlbAccess={mlbAccess}
                initialGameId={initialGameId}
                legs={legs}
                onAddLeg={l => setLegs(prev => [...prev, l])}
                onRemoveLeg={i => setLegs(prev => prev.filter((_, j) => j !== i))}
                onUpdateLeg={(index,pick)=>setLegs(previous=>previous.map((leg,i)=>i===index?pick:leg))}
                onClose={() => activateMode('take')}
              />
              {legs.length > 0 && (
                <div className="ss-composer-wager">
                  <label htmlFor={`${modePanelId}-wager`}>Wager <span>optional</span></label>
                  <i>$</i>
                  <input
                    id={`${modePanelId}-wager`} type="number" min="0" step="1" value={wager}
                    onChange={e => setWager(e.target.value)}
                    placeholder="0.00"
                    className="ss-composer-wager-input"
                  />
                  {(() => {
                    const wagerNum = parseFloat(wager)
                    if (isNaN(wagerNum) || wagerNum <= 0) return null
                    const combined = legs.length > 1 ? combineOdds(legs.map(l => l.odds ?? 0)) : (legs[0].odds ?? 0)
                    const { profit } = calcPayout(wagerNum, combined)
                    return <span className="ss-composer-payout">To win <strong>{fmtUsd(profit)}</strong></span>
                  })()}
                </div>
              )}
            </>
          )}

          {/* Poll form */}
          {showPollForm && (
            <div className="ss-composer-poll">
              <div className="ss-composer-poll-head">
                <span><BarChart2 size={13}/> Poll</span>
                <Pressable type="button" onClick={() => activateMode('take')} aria-label="Close poll">
                  <X size={14} />
                </Pressable>
              </div>
              <div className="ss-composer-poll-options">
                {pollOptions.map((opt, i) => (
                  <div key={i} className="ss-composer-poll-option">
                    <input value={opt} onChange={e => setPollOptions(opts => opts.map((o, j) => j === i ? e.target.value : o))}
                      aria-label={`Poll option ${i + 1}`} placeholder={`Option ${i + 1}`} className="ss-input" />
                    {pollOptions.length > 2 && (
                      <Pressable type="button" onClick={() => setPollOptions(opts => opts.filter((_, j) => j !== i))}
                        className="ss-composer-poll-remove" aria-label={`Remove option ${i + 1}`}>
                        <X size={14} />
                      </Pressable>
                    )}
                  </div>
                ))}
                {pollOptions.length < 4 && (
                  <Pressable type="button" onClick={() => setPollOptions(opts => [...opts, ''])}
                    className="ss-composer-poll-add">
                    <Plus size={12} /> Add option
                  </Pressable>
                )}
                <div className="ss-composer-poll-duration" role="group" aria-label="Poll duration">
                  <span>Duration</span>
                  {['1', '6', '24', '48', '72'].map(h => (
                    <Pressable key={h} type="button" aria-pressed={pollDuration === h} onClick={() => setPollDuration(h)}>
                      {h}h
                    </Pressable>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Image preview */}
          {(imageUrl || uploadingImage) && (
            <div className="ss-composer-media-preview">
              {uploadingImage ? (
                <div className="ss-composer-media-loading">
                  Uploading…
                </div>
              ) : (
                <>
                  <SafeImage src={imageUrl} alt="" className="ss-composer-media-image" />
                  <Pressable
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="ss-composer-media-remove"
                    aria-label="Remove image"
                  >
                    <X size={12} />
                  </Pressable>
                </>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="ss-composer-error">{error}</p>
          )}

          {/* Media tools and posting stay together at narrow widths. */}
          <div className="ss-feed-composer-actions">
            <div className="ss-feed-composer-tools">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f); e.target.value = '' }}
              />
              <ComposerBtn
                icon={<ImageIcon size={14} />}
                label="Photo"
                active={!!imageUrl || uploadingImage}
                onClick={() => imageInputRef.current?.click()}
              />
              <EmojiPicker onSelect={insertAtCursor} />
              <GifPicker onSelect={setImageUrl} />
              <Pressable type="button" className="ss-composer-spoiler" aria-label="Mark post as spoiler" title="Spoiler" data-active={isSpoiler} aria-pressed={isSpoiler} onClick={() => setIsSpoiler(value => !value)}>
                <EyeOff size={14}/><span>Spoiler</span>
              </Pressable>
            </div>
            <div className="ss-feed-composer-submit">
              {content.length > 400 && (
                <span className="ss-composer-count" data-low={remaining < 50}>{remaining}</span>
              )}
              {(() => {
                const pickIncomplete = showPickForm && legs.length === 0
                const pollIncomplete = showPollForm && pollOptions.filter(option => option.trim()).length < 2
                const hasPayload = !!content.trim() || !!imageUrl || (showPickForm && legs.length > 0) || (showPollForm && !pollIncomplete)
                const disabled = !hasPayload || posting || uploadingImage || pickIncomplete || pollIncomplete
                const button = (
                  <Button type="button" onClick={handlePost} disabled={disabled} className="ss-composer-post-button">
                    {posting ? 'Posting…' : 'Post'}
                  </Button>
                )
                return pickIncomplete ? <Tooltip content="Finish selecting a player and market first">{button}</Tooltip> : button
              })()}
            </div>
          </div>
          </>}
          </div>
        </div>
      </div>
    </div>
  )
}

function ComposerBtn({ icon, label, active, activeColor, activeFg, onClick }: {
  icon: React.ReactNode; label?: string; active?: boolean
  activeColor?: string; activeFg?: string; onClick: () => void
}) {
  return (
    <Button type="button" variant="ghost" onClick={onClick} aria-label={label} className="ss-composer-tool" style={{
      background: active ? (activeColor ?? 'var(--surface-3)') : undefined,
      color: active ? (activeFg ?? 'var(--text-1)') : undefined,
    }}
    onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'var(--surface-3)'; (e.currentTarget as HTMLElement).style.color = 'var(--text-2)'; }}
    onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = active ? (activeFg ?? 'var(--text-1)') : 'var(--text-3)'; }}>
      {icon}
      {/* Label text hides below sm — Pick/Poll/Photo with full text plus
          Public+Post didn't fit one row under ~360px. */}
      {label && <span className="hidden sm:inline">{label}</span>}
    </Button>
  )
}
