'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { ArrowLeft, ArrowUp, Check, ChevronRight, ChartPie, Clock3, Gauge, History, Plus, Search, SlidersHorizontal, Square, TrendingDown, TrendingUp, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { AgentChatInput } from '@/components/premium/agent-chat-input/agent-chat-input'
import { SPARK_COLORS, parseVoltContext, type Spark, type VoltChat, type VoltEvent, type VoltRun } from '@/lib/volt/types'
import type { VoltQuickAction } from '@/lib/volt/direct'
import { SafeImage } from '@/components/ui/SafeImage'
import { VoltCharacter } from './VoltCharacter'
import { VoltResearchCard } from './VoltResearchCard'
import { VoltAnswer } from './VoltAnswer'
import { VoltUsageExperience } from './VoltUsageExperience'
import { remainingPercent, type VoltMemberUsage as MemberUsage, type SparkMood } from '@/lib/volt/member'
import styles from './pilot.module.css'

const DEFAULT_SPARK: Spark = { id: '', name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }
type Bootstrap = { sparks: Spark[]; chats: VoltChat[]; nextChatsBefore?: string | null; memberUsage: MemberUsage; preferences?: { activeSparkId: string | null; animated: boolean }; paidCredits: false; providerReady: boolean }
async function api(url: string, body?: unknown) {
  const response = await fetch(url, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'VOLT is unavailable. Try again shortly.')
  return data
}
const ConversationTurn = memo(function ConversationTurn({ run, name, onClose, onAsk, busy }: { run: VoltRun; name: string; onClose: () => void; onAsk: (prompt: string) => void; busy: boolean }) {
  return <article className={styles.turn}><div className={styles.question}>{run.prompt}</div><div className={run.answer ? styles.answer : styles.cardAnswer}>{run.answer && <><span className={styles.author}>{name}</span><div className={styles.prose}><VoltAnswer text={run.answer}/></div></>}{run.sources.length > 0 && <div className={styles.sources}>{run.sources.filter(source => source.artifact || !run.sources.some(item => item.artifact)).map(source => <VoltResearchCard key={source.id} source={source} onClose={onClose} onAsk={onAsk} busy={busy}/>)}</div>}{run.error_message && <small className={styles.interrupted}>{run.error_message}</small>}</div></article>
})

function ResearchIcon({ league, kind }: { league: Spark['jersey']; kind: 'schedule' | 'loss' | 'gain' | 'share' }) {
  return <span aria-hidden="true" className={styles.promptIcon} data-kind={kind}>
    {kind === 'schedule' ? <SafeImage src={`https://a.espncdn.com/i/teamlogos/leagues/500/${league}.png`} alt="" width={24} height={24} fallback={<ChartPie size={18}/>} />
      : kind === 'loss' ? <TrendingDown size={18}/> : kind === 'gain' ? <TrendingUp size={18}/> : <ChartPie size={18}/>}
  </span>
}

function SparkBadge({ spark }: { spark?: Spark }) {
  if (!spark) return <Clock3 size={16} aria-hidden="true"/>
  return <span className={styles.sparkBadge} style={{ '--spark-tint': spark.color } as CSSProperties} aria-hidden="true">
    <VoltCharacter {...spark} animated={false}/>
  </span>
}

export function VoltPanel({ open, onClose, animated = true, onMotionChange, onPresentationChange, startView = 'chat' }: { open: boolean; onClose: () => void; animated?: boolean; onMotionChange?: (value: boolean) => void; onPresentationChange?: (value: {spark: Spark; mood: SparkMood; animated: boolean}) => void; startView?: 'chat' | 'spark' }) {
  const path = usePathname(), nba = path.startsWith('/the-paint') || path.startsWith('/nba')
  const query = useSearchParams(), pageScope = parseVoltContext({ sport: nba ? 'nba' : path.startsWith('/the-sideline') ? 'nfl' : '', date: query.get('date'), game: query.get('game'), market: query.get('market') })
  const [data, setData] = useState<Bootstrap | null>(null), [view, setView] = useState<'chat' | 'history' | 'spark' | 'usage'>(startView)
  const [chatId, setChatId] = useState<string | null>(null), [sparkId, setSparkId] = useState(''), [runs, setRuns] = useState<VoltRun[]>([])
  const [draft, setDraft] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [activity, setActivity] = useState('')
  const [older, setOlder] = useState<string | null>(null), [paging, setPaging] = useState(false)
  const [historySearch, setHistorySearch] = useState('')
  const [sparkDraft, setSparkDraft] = useState<Spark>(DEFAULT_SPARK), [saving, setSaving] = useState(false)
  const [reaction, setReaction] = useState<SparkMood>('idle'), reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const abort = useRef<AbortController | null>(null), sending = useRef(false), list = useRef<HTMLDivElement>(null), follow = useRef(true), epoch = useRef(0), loaded = useRef(false)
  const preferencesApplied = useRef(false)
  const spark = data?.sparks.find(s => s.id === sparkId) ?? data?.sparks[0] ?? DEFAULT_SPARK
  const refresh = useCallback(async () => { const result: Bootstrap = await api('/api/volt'); setData(result); setSparkId(id => id || result.preferences?.activeSparkId || result.sparks[0]?.id || ''); if (!loaded.current && startView === 'spark') setSparkDraft(result.sparks.find(s=>s.id===result.preferences?.activeSparkId)??result.sparks[0]??DEFAULT_SPARK); return result }, [startView])
  const mood: SparkMood = busy ? activity === 'Writing' ? 'writing' : /Reading|Checking/.test(activity) ? 'reading' : 'thinking' : reaction
  useEffect(() => { if (data) onPresentationChange?.({ spark, mood, animated }) }, [data, spark, mood, animated, onPresentationChange])
  useEffect(() => { if (data?.preferences && !preferencesApplied.current) { preferencesApplied.current = true; onMotionChange?.(data.preferences.animated) } }, [data, onMotionChange])
  useEffect(() => { const show=()=>{if(!busy&&data){setSparkDraft(spark);setView('spark')}};window.addEventListener('ss-volt-settings',show);return()=>window.removeEventListener('ss-volt-settings',show) }, [busy,data,spark])
  useEffect(() => {
    if (!open || loaded.current) return
    let active = true
    refresh().then(() => { if (active) { loaded.current = true; setError('') } }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, refresh])
  useEffect(() => () => { abort.current?.abort(); if (reactionTimer.current) clearTimeout(reactionTimer.current) }, [])
  const react = useCallback((next: SparkMood) => { if (reactionTimer.current) clearTimeout(reactionTimer.current); setReaction(next); reactionTimer.current = setTimeout(() => setReaction('idle'), 2400) }, [])
  async function activateSpark(next: Spark) { await api('/api/volt/preferences', { sparkId: next.id, animated }); newChat(); setSparkId(next.id); setView('chat') }
  useEffect(() => { if (open && follow.current && list.current) list.current.scrollTop = list.current.scrollHeight }, [runs, activity, open])
  const newChat = () => { if (busy) return; epoch.current++; setChatId(null); setRuns([]); setOlder(null); setLoading(false); setError(''); setView('chat'); follow.current = true }
  async function loadChat(chat: VoltChat) {
    if (busy) return
    const revision = ++epoch.current
    setLoading(true); setError(''); setView('chat')
    try { const result = await api(`/api/volt?chat=${chat.id}`); if (revision !== epoch.current) return; setChatId(chat.id); setSparkId(chat.spark_id); setRuns(result.runs); setOlder(result.before ?? null); follow.current = true; void api('/api/volt/preferences', { sparkId: chat.spark_id, animated }).catch(() => {}) }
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
  const send = useCallback(async (question: string, action?: VoltQuickAction) => {
    if (sending.current || busy || loading || !data || !question.trim()) return
    sending.current = true
    const prompt = question.trim(); setError(''); setBusy(true); setActivity('Opening research'); setDraft(''); follow.current = true
    const controller = new AbortController(); abort.current = controller
    let id = chatId, runId = ''
    try {
      if (!id) { const result = await api('/api/volt', { action: 'create_chat', id: crypto.randomUUID(), sparkId: spark.id }); id = result.chat.id; setChatId(id) }
      runId = crypto.randomUUID()
      const local: VoltRun = { id: runId, chat_id: id!, prompt, answer: '', sources: [], status: 'running', error_message: null, created_at: new Date().toISOString(), input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0 }
      setRuns(rows => [...rows, local]); setActivity('Opening research')
      const query = new URLSearchParams(window.location.search)
      const context = nba || path.startsWith('/the-sideline') ? { sport: nba ? 'nba' : 'nfl', date: query.get('date'), game: query.get('game'), market: query.get('market') } : undefined
      const response = await fetch('/api/volt/run', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: runId, chatId: id, prompt, context, ...(action ? { action } : {}) }), signal: controller.signal })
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
            if (event.type === 'text') { setActivity('Writing'); setRuns(rows => rows.map(r => r.id === runId ? { ...r, answer: r.answer + event.text } : r)) }
            if (event.type === 'source') setRuns(rows => rows.map(r => r.id === runId ? { ...r, sources: [...r.sources, event.source] } : r))
            if (event.type === 'error') { terminal = true; throw new Error(event.error) }
            if (event.type === 'done') { terminal = true; react('happy'); setRuns(rows => rows.map(r => r.id === runId ? { ...r, status: 'complete' } : r)) }
          }
        }
        if (!terminal) throw new Error('Connection interrupted. Reopen this chat to check the saved response.')
      } finally { reader.releaseLock() }
    } catch (e) {
      const message = controller.signal.aborted ? 'Research stopped. Your conversation is saved.' : e instanceof Error ? e.message : 'Research unavailable'
      setError(message); setRuns(rows => rows.map(r => r.id === runId ? { ...r, status: controller.signal.aborted ? 'interrupted' : 'failed', error_message: message } : r)); setDraft(current => current || prompt)
      react(controller.signal.aborted ? 'idle' : 'concerned')
    } finally { sending.current = false; setBusy(false); setActivity(''); abort.current = null; void refresh().catch(() => {}) }
  }, [busy, loading, data, chatId, spark.id, nba, path, refresh, react])
  async function saveSpark(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError('')
    try {
      const result = await api('/api/volt', { action: sparkDraft.id ? 'save_spark' : 'create_spark', id: sparkDraft.id || crypto.randomUUID(), spark: sparkDraft })
      await refresh(); if (result.spark.id === spark.id) { await api('/api/volt/preferences', { sparkId: result.spark.id, animated }); setView('chat') } else await activateSpark(result.spark)
      window.dispatchEvent(new Event('ss-volt-preferences-changed'))
    } catch (e) { setError(e instanceof Error ? e.message : 'Spark could not be saved') }
    finally { setSaving(false) }
  }
  const usageLeft = data?.memberUsage ? remainingPercent(data.memberUsage) : null
  const league = nba ? 'nba' : path.startsWith('/the-sideline') ? 'nfl' : spark.jersey
  const quickPrompts = league === 'nba'
    ? ['Show me today’s NBA slate', 'Explain team share vs category share', 'Find players losing team share in threes']
    : ['Show me the next NFL slate', 'Explain team share vs category share', 'Compare receiving yards and receptions']
  const tint = { '--spark-tint': (view === 'spark' ? sparkDraft : spark).color } as CSSProperties
  const title = view === 'history' ? 'Saved chats' : view === 'spark' ? 'Your Sparks' : view === 'usage' ? 'Usage' : spark.name
  const conversationTitle = data?.chats.find(chat => chat.id === chatId)?.title || runs[0]?.prompt
  const matchingChats = data?.chats.filter(chat => `${chat.title} ${data.sparks.find(s => s.id === chat.spark_id)?.name ?? ''}`.toLowerCase().includes(historySearch.trim().toLowerCase())) ?? []
  return <ModalSurface open={open} onClose={onClose} label={title === 'VOLT' ? title : `VOLT · ${title}`} backdropClassName={styles.backdrop} panelClassName={styles.panel}>
    <header className={styles.header} style={tint}>
      {view !== 'chat' ? <Pressable className={styles.icon} onClick={() => { setView('chat'); setError('') }} aria-label="Back to conversation"><ArrowLeft size={18}/></Pressable> : runs.length ? <span className={styles.headerCharacter}><VoltCharacter {...spark} animated={animated} mood={mood} /></span> : null}
      <div className={styles.heading}><strong>{title}</strong>{view === 'chat' && conversationTitle && <span className={styles.conversationTitle}>{conversationTitle}</span>}</div>
      {view === 'chat' && <><Pressable className={styles.icon} disabled={busy || loading || !data} onClick={() => { setView('history'); setError('') }} aria-label="Saved chats"><History size={18}/></Pressable><Pressable className={styles.icon} disabled={busy || loading || !data} onClick={() => { setSparkDraft(spark); setView('spark'); setError('') }} aria-label="Customize Sparks"><SlidersHorizontal size={18}/></Pressable></>}
      <Pressable className={styles.icon} onClick={onClose} aria-label="Minimize VOLT"><X size={19}/></Pressable>
    </header>
    {view === 'chat' && <>
      <div className={styles.messages} style={tint} ref={list} onScroll={() => { const el = list.current; follow.current = !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 90 }}>
        {older && <Pressable className={styles.secondary} disabled={paging || busy} onClick={() => void loadMore()}>{paging ? 'Loading…' : 'Earlier messages'}</Pressable>}
        {loading && <div className={styles.chatLoading} role="status"><VoltCharacter {...spark} animated={animated} mood="reading"/><span>Opening your conversation…</span></div>}
        {!loading && runs.length === 0 && <div className={styles.welcome}>
          <div className={styles.welcomeCharacter}><VoltCharacter {...spark} animated={animated}/></div>
          <h2>What are we researching?</h2>
          {pageScope?.game && pageScope.date && <div className={styles.quickActions} aria-label="Current game research"><Pressable disabled={!data || busy} onClick={() => void send('Show this game’s moneyline', 'game_markets')}><ResearchIcon league={league} kind="schedule"/><span>Game lines</span><ChevronRight size={16}/></Pressable>{pageScope.market && <><Pressable disabled={!data || busy} onClick={() => void send(`Show team share losses in ${pageScope.market?.replaceAll('_', ' ')}`, 'team_loss')}><ResearchIcon league={league} kind="loss"/><span>Team share losses</span><ChevronRight size={16}/></Pressable><Pressable disabled={!data || busy} onClick={() => void send(`Show category share gains in ${pageScope.market?.replaceAll('_', ' ')}`, 'category_gain')}><ResearchIcon league={league} kind="gain"/><span>Category share gains</span><ChevronRight size={16}/></Pressable></>}</div>}
          {!pageScope?.game && <div className={styles.prompts}>
            {quickPrompts.map((text, index) => <Pressable key={text} onClick={() => {
              setDraft(text)
              input.current?.focus()
            }} disabled={!data || !data.providerReady}>
              <ResearchIcon league={league} kind={index === 0 ? 'schedule' : index === 2 && league === 'nba' ? 'loss' : 'share'} />
              <span>{text}</span><ChevronRight size={16}/>
            </Pressable>)}
          </div>}
        </div>}
        {!loading && runs.map(run => <ConversationTurn key={run.id} run={run} name={spark.name} onClose={onClose} onAsk={send} busy={busy}/>)}
        {busy && <div className={styles.sparkActivity} role="status" aria-label={`${spark.name} is ${mood}`}><VoltCharacter {...spark} animated={animated} mood={mood}/><span className={styles.srOnly}>{spark.name} is {mood}</span></div>}
      </div>
      <footer className={styles.composerArea}>
        {error && runs.at(-1)?.error_message !== error && <div className={styles.error} role="alert">{error}{!data && <Pressable onClick={() => { setLoading(true); refresh().then(() => { loaded.current = true; setError('') }).catch(e => setError(e.message)).finally(() => setLoading(false)) }}>Retry</Pressable>}</div>}
        {data && !data.providerReady && <p className={styles.error}>VOLT isn’t connected yet.</p>}
        <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(draft) }}>
          <AgentChatInput className={styles.agentComposer} value={draft} onValueChange={setDraft} status={busy ? 'streaming' : 'ready'} clearOnSubmit={false} onSubmit={payload => void send(payload.text)} models={[]} agents={[]} skills={[]} reasoningLevels={[]} speedModes={[]} allowFileUpload={false} slots={{
            input: <><label className={styles.srOnly} htmlFor="volt-prompt">Ask your Spark</label><textarea data-ss-research-field="" ref={input} id="volt-prompt" rows={2} maxLength={4000} value={draft} placeholder="Ask about a game or player…" disabled={loading || !data?.providerReady} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(min-width: 768px)').matches) { event.preventDefault(); void send(draft) } }}/></>,
            toolbar: <div className={styles.composerActions}>
              <div className={styles.composerMeta}>
                <Pressable type="button" disabled={busy} onClick={newChat}><Plus size={16}/>New chat</Pressable>
                <Pressable type="button" disabled={busy || loading || !data} onClick={() => setView('usage')}
                  aria-label={usageLeft === null ? 'Usage' : `Usage, ${usageLeft}% remaining this month`}>
                  {usageLeft === null ? <Gauge size={16}/> : <svg className={styles.usageDial} viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${usageLeft} 100`} />
                  </svg>}Usage
                </Pressable>
              </div>
              {busy ? <Pressable key="stop" type="button" className={styles.send} aria-label="Stop research" onClick={event => { event.preventDefault(); event.stopPropagation(); abort.current?.abort() }}><Square size={15} fill="currentColor"/></Pressable> : <Pressable key="send" type="submit" className={styles.send} aria-label="Send question" disabled={!draft.trim() || loading || !data?.providerReady}><ArrowUp size={19}/></Pressable>}</div>,
          }}/>
        </form>
      </footer>
    </>}
    {view === 'history' && <div className={styles.body}><Pressable className={styles.primary} onClick={newChat}><Plus size={16}/> New research chat</Pressable><label className={styles.historySearch}><span>Find a conversation</span><div><Search size={16} aria-hidden="true"/><input data-ss-research-field="" type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder="Search saved chats"/></div></label>{data?.chats.length === 0 ? <p className={styles.quiet}>Your conversations will appear here after your first question.</p> : matchingChats.length === 0 && <p className={styles.quiet} role="status">No matching conversations in this list.</p>}{matchingChats.map(chat => {
        const owner = data?.sparks.find(s => s.id === chat.spark_id)
        return <Pressable className={styles.chatItem} key={chat.id} aria-current={chat.id === chatId ? 'true' : undefined} onClick={() => void loadChat(chat)}>
          <SparkBadge spark={owner} />
          <span><b>{chat.title}</b><small>{new Date(chat.updated_at).toLocaleDateString()} · {owner?.name ?? 'Spark'}</small></span><ChevronRight size={15}/>
        </Pressable>
      })}{data?.nextChatsBefore && <Pressable className={styles.secondary} disabled={paging} onClick={() => void loadMore(true)}>{paging ? 'Loading…' : 'More saved chats'}</Pressable>}{error && <p className={styles.error} role="alert">{error}</p>}</div>}
    {view === 'spark' && <div className={styles.body} style={tint}>
      <div className={styles.sparkList}>{data?.sparks.map(s => <Pressable key={s.id} aria-pressed={sparkDraft.id === s.id} onClick={() => setSparkDraft(s)}><SparkBadge spark={s} /><span>{s.name}</span></Pressable>)}{(data?.sparks.length ?? 0) < 8 && <Pressable onClick={() => setSparkDraft({ ...DEFAULT_SPARK, name: 'My Spark', id: '' })}><Plus size={13}/> Add</Pressable>}</div>
      <form className={styles.sparkForm} onSubmit={saveSpark}>
        <div className={styles.sparkPreview}><VoltCharacter {...sparkDraft} animated={animated}/></div>
        <label>Spark name<input data-ss-research-field="" value={sparkDraft.name} maxLength={32} required onChange={e => setSparkDraft({ ...sparkDraft, name: e.target.value })}/></label>
        <fieldset><legend>Body color</legend><div className={styles.swatches}>{SPARK_COLORS.map(color => <Pressable type="button" key={color} style={{ background: color }} aria-label={`Color ${color}`} aria-pressed={sparkDraft.color === color} onClick={() => setSparkDraft({ ...sparkDraft, color })}>{sparkDraft.color === color && <Check size={18}/>}</Pressable>)}</div></fieldset>
        <div className={styles.formRow}><label>Jersey<SelectField branding="sport" value={sparkDraft.jersey} onChange={e => setSparkDraft({ ...sparkDraft, jersey: e.target.value as Spark['jersey'] })}><option value="nba">Basketball</option><option value="nfl">Football</option></SelectField></label><label>Number<input data-ss-research-field="" type="number" min="0" max="99" required value={sparkDraft.number} onChange={e => setSparkDraft({ ...sparkDraft, number: Number(e.target.value) })}/></label></div>
        {onMotionChange && <label className={styles.motionOption}><input data-ss-research-field="" type="checkbox" checked={animated} onChange={e => { const next = e.target.checked; void api('/api/volt/preferences', { sparkId: spark.id, animated: next }).then(() => onMotionChange(next)).catch(e => setError(e.message)) }}/><span>Animate Spark</span></label>}
        <label className={styles.memoryLabel}>Research memory<textarea data-ss-research-field="" rows={6} maxLength={3000} value={sparkDraft.research_memory ?? ''} placeholder="What should VOLT remember about how you research?" onChange={event => setSparkDraft({ ...sparkDraft, research_memory: event.target.value })}/></label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <Pressable className={styles.primary} disabled={saving}>{saving ? 'Saving…' : 'Save Spark & memory'}</Pressable>
        {sparkDraft.id && sparkDraft.id !== spark.id && <Pressable type="button" className={styles.secondary} onClick={() => { void activateSpark(sparkDraft).catch(e => setError(e.message)) }}>Use {sparkDraft.name}</Pressable>}

      </form>
    </div>}
    {view === 'usage' && data?.memberUsage && <div className={styles.body}><VoltUsageExperience usage={data.memberUsage} onRefresh={refresh} onSettings={onClose}/></div>}
  </ModalSurface>
}
