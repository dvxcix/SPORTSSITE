'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowUp, Check, ChevronRight, Clock3, History, LockKeyhole, Plus, SlidersHorizontal, Square, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { SafeImage } from '@/components/ui/SafeImage'
import { SPARK_COLORS, type Spark, type VoltChat, type VoltEvent, type VoltRun, type VoltSource, type VoltUsage } from '@/lib/volt/types'
import { VoltCharacter } from './VoltCharacter'
import styles from './pilot.module.css'

const DEFAULT_SPARK: Spark = { id: '', name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }
type Bootstrap = { sparks: Spark[]; chats: VoltChat[]; nextChatsBefore?: string | null; usage: VoltUsage; paidCredits: false; providerReady: boolean }
async function api(url: string, body?: unknown) {
  const response = await fetch(url, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'VOLT is unavailable. Try again shortly.')
  return data
}
function SourceCard({ source, onClose }: { source: VoltSource; onClose: () => void }) {
  // Only application-owned research URLs are rendered, including for historical saved sources.
  const href = /^\/(the-paint|the-sideline)(?:\?|$)/.test(source.href) ? source.href : '#'
  return <Link href={href} className={styles.source} onClick={onClose}>
    <div><span className={styles.league}>{source.sport.toUpperCase()}</span><strong>{source.title}</strong><ChevronRight size={15} /></div>
    <p>{source.note}</p>
    {source.rows?.slice(0, 3).map((row, i) => <div className={styles.sourceRow} key={i}>{row.image && <SafeImage src={row.image} alt="" width={28} height={28} />}<span><b>{row.name}</b><small>{row.detail}</small></span></div>)}
    <small>{source.observedAt ? `Observed ${new Date(source.observedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York', timeZoneName: 'short' })}` : 'Schedule reference · no price observation'}</small>
  </Link>
}
export function VoltPanel({ open, onClose, animated = true, onMotionChange }: { open: boolean; onClose: () => void; animated?: boolean; onMotionChange?: (value: boolean) => void }) {
  const path = usePathname(), nba = path.startsWith('/the-paint') || path.startsWith('/nba')
  const [data, setData] = useState<Bootstrap | null>(null), [view, setView] = useState<'chat' | 'history' | 'spark' | 'usage'>('chat')
  const [chatId, setChatId] = useState<string | null>(null), [sparkId, setSparkId] = useState(''), [runs, setRuns] = useState<VoltRun[]>([])
  const [draft, setDraft] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [activity, setActivity] = useState('')
  const [older, setOlder] = useState<string | null>(null), [paging, setPaging] = useState(false)
  const [sparkDraft, setSparkDraft] = useState<Spark>(DEFAULT_SPARK), [saving, setSaving] = useState(false)
  const abort = useRef<AbortController | null>(null), sending = useRef(false), list = useRef<HTMLDivElement>(null), follow = useRef(true), epoch = useRef(0), loaded = useRef(false)
  const spark = data?.sparks.find(s => s.id === sparkId) ?? data?.sparks[0] ?? DEFAULT_SPARK
  const refresh = useCallback(async () => { const result: Bootstrap = await api('/api/volt'); setData(result); setSparkId(id => id || result.sparks[0]?.id || ''); return result }, [])
  useEffect(() => {
    if (!open || loaded.current) return
    let active = true
    refresh().then(() => { if (active) { loaded.current = true; setError('') } }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, refresh])
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => { if (open && follow.current && list.current) list.current.scrollTop = list.current.scrollHeight }, [runs, activity, open])
  const newChat = () => { if (busy) return; epoch.current++; setChatId(null); setRuns([]); setOlder(null); setLoading(false); setError(''); setView('chat'); follow.current = true }
  async function loadChat(chat: VoltChat) {
    if (busy) return
    const revision = ++epoch.current
    setLoading(true); setError(''); setView('chat')
    try { const result = await api(`/api/volt?chat=${chat.id}`); if (revision !== epoch.current) return; setChatId(chat.id); setSparkId(chat.spark_id); setRuns(result.runs); setOlder(result.before ?? null); follow.current = true }
    catch (e) { if (revision === epoch.current) setError(e instanceof Error ? e.message : 'Chat unavailable') }
    finally { if (revision === epoch.current) setLoading(false) }
  }
  async function loadMore(history = false) {
    if (paging) return
    setPaging(true); setError(''); const revision = epoch.current
    try {
      if (history && data?.nextChatsBefore) { const result: Bootstrap = await api(`/api/volt?before=${encodeURIComponent(data.nextChatsBefore)}`); setData(current => current ? { ...current, chats: [...current.chats, ...result.chats], nextChatsBefore: result.nextChatsBefore } : current) }
      else if (chatId && older) { const result = await api(`/api/volt?chat=${chatId}&before=${encodeURIComponent(older)}`); if (revision === epoch.current) { follow.current = false; setRuns(current => [...result.runs, ...current]); setOlder(result.before ?? null) } }
    } catch (e) { setError(e instanceof Error ? e.message : 'History unavailable') }
    finally { setPaging(false) }
  }
  async function send(question = draft) {
    if (sending.current || busy || loading || !data || !question.trim()) return
    sending.current = true
    const prompt = question.trim(); setError(''); setBusy(true); setActivity('Opening research'); setDraft(''); follow.current = true
    const controller = new AbortController(); abort.current = controller
    let id = chatId, runId = ''
    try {
      if (!id) { const result = await api('/api/volt', { action: 'create_chat', id: crypto.randomUUID(), sparkId: spark.id }); id = result.chat.id; setChatId(id) }
      runId = crypto.randomUUID()
      const local: VoltRun = { id: runId, chat_id: id!, prompt, answer: '', sources: [], status: 'running', error_message: null, created_at: new Date().toISOString(), input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0 }
      setRuns(rows => [...rows, local]); setActivity('Connecting to Claude')
      const query = new URLSearchParams(window.location.search)
      const context = nba || path.startsWith('/the-sideline') ? { sport: nba ? 'nba' : 'nfl', date: query.get('date'), game: query.get('game'), market: query.get('market') } : undefined
      const response = await fetch('/api/volt/run', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: runId, chatId: id, prompt, context }), signal: controller.signal })
      if (!response.ok) { const result = await response.json(); throw new Error(result.error ?? 'Research unavailable') }
      if (!response.body) throw new Error('Research stream unavailable')
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '', terminal = false
      try {
        while (true) {
          const part = await reader.read(); if (part.done) break
          buffer += decoder.decode(part.value, { stream: true })
          let cut: number
          while ((cut = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, cut); buffer = buffer.slice(cut + 1); if (!line) continue
            const event: VoltEvent = JSON.parse(line)
            if (event.type === 'activity') setActivity(event.label)
            if (event.type === 'text') setRuns(rows => rows.map(r => r.id === runId ? { ...r, answer: r.answer + event.text } : r))
            if (event.type === 'source') setRuns(rows => rows.map(r => r.id === runId ? { ...r, sources: [...r.sources, event.source] } : r))
            if (event.type === 'error') { terminal = true; throw new Error(event.error) }
            if (event.type === 'done') { terminal = true; setRuns(rows => rows.map(r => r.id === runId ? { ...r, status: 'complete' } : r)) }
          }
        }
        if (!terminal) throw new Error('Connection interrupted. Reopen this chat to check the saved response.')
      } finally { reader.releaseLock() }
    } catch (e) {
      const message = controller.signal.aborted ? 'Research stopped. Your conversation is saved.' : e instanceof Error ? e.message : 'Research unavailable'
      setError(message); setRuns(rows => rows.map(r => r.id === runId ? { ...r, status: controller.signal.aborted ? 'interrupted' : 'failed', error_message: message } : r)); setDraft(current => current || prompt)
    } finally { sending.current = false; setBusy(false); setActivity(''); abort.current = null; void refresh().catch(() => {}) }
  }
  async function saveSpark(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('')
    try {
      const result = await api('/api/volt', { action: sparkDraft.id ? 'save_spark' : 'create_spark', id: sparkDraft.id || crypto.randomUUID(), spark: sparkDraft })
      await refresh(); if (!sparkDraft.id) { newChat(); setSparkId(result.spark.id) }; setView('chat')
    } catch (e) { setError(e instanceof Error ? e.message : 'Spark could not be saved') }
    finally { setSaving(false) }
  }
  const title = view === 'history' ? 'Saved chats' : view === 'spark' ? 'Your Sparks' : view === 'usage' ? 'Pilot usage' : spark.name
  return <ModalSurface open={open} onClose={onClose} label={`VOLT · ${title}`} backdropClassName={styles.backdrop} panelClassName={styles.panel}>
    <header className={styles.header}>
      {view !== 'chat' ? <button className={styles.icon} onClick={() => { setView('chat'); setError('') }} aria-label="Back to conversation"><ArrowLeft size={18}/></button> : <span className={styles.headerCharacter}><VoltCharacter {...spark} animated={animated} mood={busy ? activity.includes('Checking') ? 'reading' : 'thinking' : 'idle'} /></span>}
      <div className={styles.heading}><strong>{title}</strong><small><LockKeyhole size={10}/> Private pilot <span>· Claude</span></small></div>
      {view === 'chat' && <><button className={styles.icon} disabled={busy} onClick={() => { setView('history'); setError('') }} aria-label="Saved chats"><History size={18}/></button><button className={styles.icon} disabled={busy} onClick={() => { setSparkDraft(spark); setView('spark'); setError('') }} aria-label="Customize Sparks"><SlidersHorizontal size={18}/></button></>}
      <button className={styles.icon} onClick={onClose} aria-label="Minimize VOLT"><X size={19}/></button>
    </header>
    {view === 'chat' && <>
      <div className={styles.context}><span className={styles.contextDot}/>{nba ? 'The Court · NBA' : path.startsWith('/the-sideline') ? 'The Sideline · NFL' : 'SlipSurge research'}<span>Pregame</span></div>
      <div className={styles.messages} ref={list} onScroll={() => { const el = list.current; follow.current = !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 90 }}>
        {older && <button className={styles.secondary} disabled={paging || busy} onClick={() => void loadMore()}>{paging ? 'Loading…' : 'Earlier messages'}</button>}
        {loading && <p className={styles.quiet} role="status">Loading your workspace…</p>}
        {!loading && runs.length === 0 && <div className={styles.welcome}>
          <div className={styles.welcomeCharacter}><VoltCharacter {...spark} animated={animated}/></div>
          <h2>A second set of eyes.</h2><p>Bring the board into the conversation.<br/>Real research, with the source attached.</p>
          <div className={styles.prompts}>{(nba ? ['Show me today’s NBA slate', 'Explain team share vs category share', 'Find players losing team share in threes'] : ['Show me the next NFL slate', 'Explain team share vs category share', 'Compare receiving yards and receptions']).map(text => <button key={text} onClick={() => { setDraft(text) }} disabled={!data || !data.providerReady}><span>{text}</span><ChevronRight size={16}/></button>)}</div>
          <small>AI research companion. Check sources before acting.</small>
        </div>}
        {runs.map(run => <article className={styles.turn} key={run.id}><div className={styles.question}>{run.prompt}</div><div className={styles.answer}><span className={styles.author}>{spark.name}<small>AI</small></span>{run.answer && <div className={styles.prose}>{run.answer}</div>}{run.sources.length > 0 && <div className={styles.sources}>{run.sources.map(source => <SourceCard key={source.id} source={source} onClose={onClose}/>)}</div>}{run.error_message && <small className={styles.interrupted}>{run.error_message}</small>}</div></article>)}
        {busy && <div className={styles.activity} role="status"><span/>{activity}</div>}
      </div>
      <footer className={styles.composerArea}>
        {error && <div className={styles.error} role="alert">{error}{!data && <button onClick={() => { setLoading(true); refresh().then(() => { loaded.current = true; setError('') }).catch(e => setError(e.message)).finally(() => setLoading(false)) }}>Retry</button>}</div>}
        {data && !data.providerReady && <p className={styles.error}>Claude is not configured yet. Saved chats and Spark settings are available.</p>}
        <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send() }}>
          <label className={styles.srOnly} htmlFor="volt-prompt">Ask your Spark</label><textarea id="volt-prompt" rows={2} maxLength={4000} value={draft} placeholder="What are you looking into?" disabled={loading || !data?.providerReady} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(min-width: 768px)').matches) { event.preventDefault(); void send() } }}/>
          {busy ? <button key="stop" type="button" className={styles.send} aria-label="Stop research" onClick={event => { event.preventDefault(); event.stopPropagation(); abort.current?.abort() }}><Square size={15} fill="currentColor"/></button> : <button key="send" type="submit" className={styles.send} aria-label="Send question" disabled={!draft.trim() || loading || !data?.providerReady}><ArrowUp size={19}/></button>}
        </form>
        <div className={styles.composerMeta}><button disabled={busy} onClick={newChat}><Plus size={12}/> New chat</button><button disabled={busy} onClick={() => setView('usage')}>Usage · credits off</button></div>
      </footer>
    </>}
    {view === 'history' && <div className={styles.body}><button className={styles.primary} onClick={newChat}><Plus size={16}/> New research chat</button><p className={styles.sectionLabel}>Saved to your SlipSurge account</p>{data?.chats.length === 0 && <p className={styles.quiet}>Your conversations will appear here after your first question.</p>}{data?.chats.map(chat => <button className={styles.chatItem} key={chat.id} onClick={() => void loadChat(chat)}><Clock3 size={16}/><span><b>{chat.title}</b><small>{new Date(chat.updated_at).toLocaleDateString()} · {data.sparks.find(s => s.id === chat.spark_id)?.name ?? 'Spark'}</small></span><ChevronRight size={15}/></button>)}{data?.nextChatsBefore && <button className={styles.secondary} disabled={paging} onClick={() => void loadMore(true)}>{paging ? 'Loading…' : 'More saved chats'}</button>}{error && <p className={styles.error} role="alert">{error}</p>}</div>}
    {view === 'spark' && <div className={styles.body}>
      <div className={styles.sparkList}>{data?.sparks.map(s => <button key={s.id} aria-pressed={sparkDraft.id === s.id} onClick={() => setSparkDraft(s)}>{s.name}</button>)}{(data?.sparks.length ?? 0) < 8 && <button onClick={() => setSparkDraft({ ...DEFAULT_SPARK, name: 'My Spark', id: '' })}><Plus size={13}/> Add</button>}</div>
      <form className={styles.sparkForm} onSubmit={saveSpark}>
        <div className={styles.sparkPreview}><VoltCharacter {...sparkDraft} animated={animated}/></div>
        <label>Spark name<input value={sparkDraft.name} maxLength={32} required onChange={e => setSparkDraft({ ...sparkDraft, name: e.target.value })}/></label>
        <fieldset><legend>Body color</legend><div className={styles.swatches}>{SPARK_COLORS.map(color => <button type="button" key={color} style={{ background: color }} aria-label={`Color ${color}`} aria-pressed={sparkDraft.color === color} onClick={() => setSparkDraft({ ...sparkDraft, color })}>{sparkDraft.color === color && <Check size={18}/>}</button>)}</div></fieldset>
        <div className={styles.formRow}><label>Jersey<select value={sparkDraft.jersey} onChange={e => setSparkDraft({ ...sparkDraft, jersey: e.target.value as Spark['jersey'] })}><option value="nba">Basketball</option><option value="nfl">Football</option></select></label><label>Number<input type="number" min="0" max="99" required value={sparkDraft.number} onChange={e => setSparkDraft({ ...sparkDraft, number: Number(e.target.value) })}/></label></div>
        {onMotionChange && <label className={styles.motionOption}><input type="checkbox" checked={animated} onChange={e => onMotionChange(e.target.checked)}/><span>Animate Spark<small>Respects your system’s reduced-motion setting.</small></span></label>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={saving}>{saving ? 'Saving…' : 'Save Spark'}</button>
        {sparkDraft.id && sparkDraft.id !== spark.id && <button type="button" className={styles.secondary} onClick={() => { newChat(); setSparkId(sparkDraft.id); setView('chat') }}>Start chat with {sparkDraft.name}</button>}
        <small className={styles.quiet}>Looks are personal. Every Spark uses the same verified research tools.</small>
      </form>
    </div>}
    {view === 'usage' && <div className={styles.body}><div className={styles.usageIntro}><LockKeyhole size={22}/><h2>Testing, without top-ups.</h2><p>Paid credits are off. These are internal usage measurements, not charges to your account.</p></div><dl className={styles.usageList}><div><dt>Requests today</dt><dd>{data?.usage.requests ?? 0}</dd></div><div><dt>Research tool calls</dt><dd>{data?.usage.toolCalls ?? 0}</dd></div><div><dt>Input / output tokens</dt><dd>{data?.usage.inputTokens.toLocaleString()} / {data?.usage.outputTokens.toLocaleString()}</dd></div><div><dt>Estimated provider cost</dt><dd>${(data?.usage.estimatedCostUsd ?? 0).toFixed(4)}</dd></div></dl><p className={styles.quiet}>UTC daily window · Claude Sonnet 5.5 base rates. Interrupted requests may have unreported provider usage; their reservation is retained for review. Pilot guard: one active run, 100 requests and $10 estimated/reserved provider usage per administrator per day.</p>{!!data?.usage.uncertainRequests && <p className={styles.quiet}>{data.usage.uncertainRequests} incomplete requests today. Review their saved conversations before retrying.</p>}</div>}
  </ModalSurface>
}
