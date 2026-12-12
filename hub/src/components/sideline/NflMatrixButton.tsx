'use client'
import { Pressable } from '@/components/ui/Pressable'
import { sportsbookName } from '@/lib/sportsbooks'
import { SelectField } from '@/components/ui/SelectField'
import { publicWorkspaceFetch as fetch, currentPublicWorkspace, publicWorkspaceAccessOr } from '@/lib/publicWorkspaceClient'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Clipboard, Copy, Grid3X3, Plus, Share2, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import {
  NFL_MATRIX_BOOKS,
  NFL_MATRIX_FIELDS,
  NFL_MATRIX_PROP_TYPES,
  type NflMatrix,
  type NflMatrixCategory,
  type NflMatrixDefinition,
  type NflMatrixFactor,
  type NflMatrixPipelineStep,
} from '@/lib/nflMatrix'
import styles from './nflMatrix.module.css'

type Listing = { id: string; title: string; description: string; color: string; matrix_type: 'classic' | 'pipeline'; snapshot: NflMatrix; copy_count: number }
type EditorState = { matrix: NflMatrix | null } | null

const COLORS = ['#a7ff3f', '#35d7ff', '#ffbd45', '#ff667e', '#a78bfa', '#4de2a1']
const WINDOWS = ['season', 'l1', 'l3', 'l5', 'l10'] as const

function uid() { return `nfl-${Math.random().toString(36).slice(2, 9)}` }
function newFactor(): NflMatrixFactor {
  return { id: uid(), category: 'score', field: 'index', operator: 'gte', value: 60, window: 'season', vendor: null, propType: null, marketValue: null }
}
function newStep(): NflMatrixPipelineStep {
  return { ...newFactor(), kind: 'filter', join: 'and', direction: 'highest', scope: 'team', keep: 1 }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error ?? 'Request failed.')
  return payload as T
}

function FactorEditor({ factor, pipeline, onChange, onRemove }: {
  factor: NflMatrixFactor | NflMatrixPipelineStep
  pipeline: boolean
  onChange: (factor: NflMatrixFactor | NflMatrixPipelineStep) => void
  onRemove: () => void
}) {
  const fields = useMemo(() => NFL_MATRIX_FIELDS.filter(item => item.category === factor.category), [factor.category])
  const step = factor as NflMatrixPipelineStep
  const setCategory = (category: NflMatrixCategory) => {
    const first = NFL_MATRIX_FIELDS.find(item => item.category === category)
    const isMarket = category === 'market'
    const isPicks = category === 'picks'
    onChange({ ...factor, category, field: isMarket ? 'market' : isPicks ? 'public_picks' : first?.field ?? 'index', vendor: isMarket ? 'fanduel' : null, propType: isMarket || isPicks ? 'anytime_td' : null, marketValue: isMarket ? 'current' : null })
  }
  return (
    <article className={styles.factor} data-pipeline={pipeline || undefined}>
      <div className={styles.factorTop}>
        {pipeline ? <SelectField aria-label="Pipeline step type" value={step.kind} onChange={event => onChange({ ...step, kind: event.target.value as 'filter' | 'rank' })}><option value="filter">Filter</option><option value="rank">Rank</option></SelectField> : null}
        <SelectField aria-label="Condition category" value={factor.category} onChange={event => setCategory(event.target.value as NflMatrixCategory)}>
          <option value="score">SlipSurge score</option><option value="usage">Usage</option><option value="tracking">NFL tracking</option><option value="team">Team context</option><option value="baseline">TD baseline</option><option value="market">Sportsbook market</option><option value="picks">Public picks</option>
        </SelectField>
        <Pressable type="button" onClick={onRemove} aria-label="Remove condition"><Trash2 size={14} /></Pressable>
      </div>
      {factor.category === 'market' ? (
        <div className={styles.factorGrid}>
          <SelectField aria-label="Sportsbook market" value={factor.propType ?? 'anytime_td'} onChange={event => onChange({ ...factor, propType: event.target.value })}>{NFL_MATRIX_PROP_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</SelectField>
          <SelectField aria-label="Sportsbook" branding="book" value={factor.vendor ?? 'fanduel'} onChange={event => onChange({ ...factor, vendor: event.target.value })}>{NFL_MATRIX_BOOKS.map(book => <option value={book} key={book}>{sportsbookName(book)}</option>)}</SelectField>
          <SelectField aria-label="Market value" value={factor.marketValue ?? 'current'} onChange={event => onChange({ ...factor, marketValue: event.target.value as NflMatrixFactor['marketValue'] })}><option value="current">Current odds</option><option value="opening">Opening odds</option><option value="move">Current - open odds</option><option value="line">Prop line</option><option value="probability_move">Implied probability change (pp)</option><option value="ratio">ATD / contract ratio</option><option value="ratio_move">ATD / contract ratio change</option><option value="estimated_picks">Estimated over picks</option></SelectField>
        </div>
      ) : factor.category === 'picks' ? (
        <div className={styles.factorGrid}>
          <SelectField aria-label="Public pick market" value={factor.propType ?? 'anytime_td'} onChange={event => onChange({ ...factor, propType: event.target.value })}>{NFL_MATRIX_PROP_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</SelectField>
          <span className={styles.fixedContext}>Observed picks · latest board</span>
        </div>
      ) : (
        <div className={styles.factorGrid}>
          <SelectField aria-label="Condition field" value={factor.field} onChange={event => onChange({ ...factor, field: event.target.value })}>{fields.map(field => <option value={field.field} key={field.field}>{field.label}</option>)}</SelectField>
          {!['team', 'baseline'].includes(factor.category) ? <SelectField aria-label="Stat window" value={factor.window} onChange={event => onChange({ ...factor, window: event.target.value as NflMatrixFactor['window'] })}>{WINDOWS.map(window => <option value={window} key={window}>{window === 'season' ? 'Season' : window.toUpperCase()}</option>)}</SelectField> : <span className={styles.fixedContext}>Current game context</span>}
        </div>
      )}
      {['market', 'picks'].includes(factor.category) ? <div className={styles.factorGrid}>
        <label>Exact threshold<input data-ss-research-field="" aria-label="Exact market threshold" type="number" step="any" placeholder="Primary line" value={factor.marketLine ?? ''} onChange={event => onChange({ ...factor, marketLine: event.target.value === '' ? null : Number(event.target.value) })} /></label>
        <SelectField aria-label="Market side" value={factor.marketSide ?? 'over'} onChange={event => onChange({ ...factor, marketSide: event.target.value as 'over' | 'under' })}><option value="over">Over / milestone</option><option value="under">Under</option></SelectField>
        <SelectField aria-label="Contract type" value={factor.marketKind ?? ''} onChange={event => onChange({ ...factor, marketKind: event.target.value ? event.target.value as 'milestone' | 'over_under' : undefined })}><option value="">Primary contract</option><option value="milestone">Milestone (+)</option><option value="over_under">Over / under line</option></SelectField>
      </div> : null}
      {pipeline && step.kind === 'rank' ? (
        <div className={styles.conditionRow}><span>Keep</span><input data-ss-research-field="" aria-label="Number of ranked players to keep" type="number" min={1} max={20} value={step.keep} onChange={event => onChange({ ...step, keep: Number(event.target.value) })} /><SelectField aria-label="Rank direction" value={step.direction} onChange={event => onChange({ ...step, direction: event.target.value as 'highest' | 'lowest' })}><option value="highest">highest</option><option value="lowest">lowest</option></SelectField><SelectField aria-label="Rank scope" value={step.scope} onChange={event => onChange({ ...step, scope: event.target.value as 'team' | 'game' })}><option value="team">per team</option><option value="game">in game</option></SelectField></div>
      ) : (
        <div className={styles.conditionRow}>
          {pipeline ? <SelectField aria-label="Condition join" value={step.join} onChange={event => onChange({ ...step, join: event.target.value as 'and' | 'or' })}><option value="and">AND</option><option value="or">OR</option></SelectField> : null}
          <SelectField aria-label="Condition operator" value={factor.operator} onChange={event => onChange({ ...factor, operator: event.target.value as NflMatrixFactor['operator'] })}><option value="gte">At least</option><option value="lte">At most</option><option value="eq">Exactly</option><option value="up">Moved up</option><option value="down">Moved down</option><option value="flat">Stayed flat</option><option value="is_available">Is posted</option></SelectField>
          {['gte', 'lte', 'eq'].includes(factor.operator) ? <input data-ss-research-field="" aria-label="Condition value" type="number" step="any" value={factor.value ?? ''} onChange={event => onChange({ ...factor, value: event.target.value === '' ? null : Number(event.target.value) })} placeholder="Value" /> : null}
        </div>
      )}
    </article>
  )
}

function MatrixEditor({ initial, onClose, onSaved }: { initial: NflMatrix | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? COLORS[0])
  const [type, setType] = useState<'classic' | 'pipeline'>(initial?.matrix_type ?? 'classic')
  const [matchMode, setMatchMode] = useState<'all' | 'any'>(initial?.match_mode ?? 'all')
  const [factors, setFactors] = useState<NflMatrixFactor[]>(initial?.definition.factors ?? [newFactor()])
  const [steps, setSteps] = useState<NflMatrixPipelineStep[]>(initial?.definition.steps ?? [newStep()])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const rows = type === 'classic' ? factors : steps
  const save = async () => {
    setSaving(true); setError('')
    const definition: NflMatrixDefinition = type === 'classic' ? { factors } : { steps }
    try {
      await request(initial ? `/api/nfl-matrices/${initial.id}` : '/api/nfl-matrices', { method: initial ? 'PATCH' : 'POST', body: JSON.stringify({ name, color, matrix_type: type, match_mode: matchMode, match_any_count: 1, pipeline_scope: 'team', definition }) })
      window.dispatchEvent(new Event('ss:nfl-matrices-updated'))
      onSaved()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save.') } finally { setSaving(false) }
  }
  return (
    <ModalSurface open onClose={onClose} label="NFL Matrix editor" backdropClassName={styles.backdrop} backdropStyle={{ display: 'grid' }} panelClassName={styles.editor}>
        <header><div><h2>{initial ? 'Edit NFL Matrix' : 'Build NFL Matrix'}</h2><p>Choose the conditions that highlight players on your board.</p></div><Pressable type="button" aria-label="Close NFL Matrix editor" onClick={onClose}><X size={18} /></Pressable></header>
        <div className={styles.editorBody}>
          <label className={styles.nameField}><span>Name</span><input data-ss-research-field="" value={name} maxLength={80} onChange={event => setName(event.target.value)} placeholder="Red-zone role + ATD value" /></label>
          <div className={styles.editorOptions}><div><span>Color</span>{COLORS.map(option => <Pressable type="button" aria-label={`Use ${option}`} key={option} className={color === option ? styles.colorActive : ''} style={{ background: option }} onClick={() => setColor(option)} />)}</div><div><Pressable type="button" className={type === 'classic' ? styles.active : ''} onClick={() => setType('classic')}>Classic</Pressable><Pressable type="button" className={type === 'pipeline' ? styles.active : ''} onClick={() => setType('pipeline')}>Pipeline</Pressable></div></div>
          {type === 'classic' ? <div className={styles.matchMode}><span>Match</span><Pressable type="button" className={matchMode === 'all' ? styles.active : ''} onClick={() => setMatchMode('all')}>ALL conditions</Pressable><Pressable type="button" className={matchMode === 'any' ? styles.active : ''} onClick={() => setMatchMode('any')}>ANY condition</Pressable></div> : <p className={styles.pipelineHelp}>Pipeline steps run top-to-bottom. Filter the pool, then rank within each team or across the game.</p>}
          <div className={styles.factorList}>{rows.map((row, index) => <FactorEditor key={row.id} factor={row} pipeline={type === 'pipeline'} onChange={next => type === 'classic' ? setFactors(current => current.map((item, itemIndex) => itemIndex === index ? next as NflMatrixFactor : item)) : setSteps(current => current.map((item, itemIndex) => itemIndex === index ? next as NflMatrixPipelineStep : item))} onRemove={() => type === 'classic' ? setFactors(current => current.filter((_, itemIndex) => itemIndex !== index)) : setSteps(current => current.filter((_, itemIndex) => itemIndex !== index))} />)}</div>
          <Pressable type="button" className={styles.addCondition} onClick={() => type === 'classic' ? setFactors(current => [...current, newFactor()]) : setSteps(current => [...current, newStep()])}><Plus size={14} /> Add {type === 'classic' ? 'condition' : 'step'}</Pressable>
          {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        </div>
        <footer><Pressable type="button" onClick={onClose}>Cancel</Pressable><Pressable type="button" className={styles.save} disabled={saving || !name.trim() || !rows.length} onClick={save}>{saving ? 'Saving…' : 'Save NFL Matrix'}</Pressable></footer>
    </ModalSurface>
  )
}

export function NflMatrixButton() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => publicWorkspaceAccessOr(() => setOpen(true))
    window.addEventListener('ss:open-nfl-matrices', show)
    return () => window.removeEventListener('ss:open-nfl-matrices', show)
  }, [])
  const [tab, setTab] = useState<'mine' | 'community'>('mine')
  const [matrices, setMatrices] = useState<NflMatrix[]>([])
  const [listings, setListings] = useState<Listing[]>([])
  const [editor, setEditor] = useState<EditorState>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [loadingMatrices, setLoadingMatrices] = useState(true)
  const [loadingCommunity, setLoadingCommunity] = useState(false)
  const refresh = useCallback(async () => {
    if (currentPublicWorkspace()) { setLoadingMatrices(false); return }
    try { setMatrices((await request<{ matrices: NflMatrix[] }>('/api/nfl-matrices')).matrices) }
    catch { setMessage('NFL Matrices could not load. Try again.') }
    finally { setLoadingMatrices(false) }
  }, [])
  const refreshCommunity = useCallback(async () => {
    setLoadingCommunity(true)
    try { setListings((await request<{ listings: Listing[] }>('/api/nfl-matrix-marketplace')).listings) }
    catch { setMessage('NFL community matrices could not load. Try again.') }
    finally { setLoadingCommunity(false) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [refresh])
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => void refreshCommunity(), 0)
    return () => window.clearTimeout(timer)
  }, [open, refreshCommunity])
  const mutate = async (label: string, task: () => Promise<unknown>) => {
    setBusy(label); setMessage('')
    try { await task(); await refresh(); window.dispatchEvent(new Event('ss:nfl-matrices-updated')); setMessage('Done.') } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Request failed.') } finally { setBusy('') }
  }
  const copyCode = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setMessage('Element code copied.') }
    catch { setMessage('Element code could not be copied.') }
  }
  return (
    <>
      <Pressable type="button" className={`matrix-fab ${styles.fab}`} onClick={() => publicWorkspaceAccessOr(() => setOpen(true))}><Grid3X3 size={15} /> NFL Matrix{matrices.length ? <span>{matrices.length}</span> : null}</Pressable>
      <ModalSurface open={open && !editor} onClose={() => setOpen(false)} label="NFL Matrices" backdropClassName={styles.backdrop} backdropStyle={{ display: 'grid' }} panelClassName={styles.drawer}>
        <header><div><small>THE SIDELINE</small><h2>NFL Matrices</h2><p>Saved player filters and community templates.</p></div><Pressable type="button" aria-label="Close NFL Matrices" onClick={() => setOpen(false)}><X size={18} /></Pressable></header>
        <nav aria-label="NFL Matrix views"><Pressable type="button" aria-pressed={tab === 'mine'} className={tab === 'mine' ? styles.active : ''} onClick={() => setTab('mine')}>My NFL Matrices</Pressable><Pressable type="button" aria-pressed={tab === 'community'} className={tab === 'community' ? styles.active : ''} onClick={() => setTab('community')}>NFL Community</Pressable></nav>
        <div className={styles.drawerBody}>
          {tab === 'mine' ? <>
            <Pressable type="button" className={styles.newMatrix} onClick={() => setEditor({ matrix: null })}><Plus size={15} /> New NFL Matrix</Pressable>
            <div className={styles.matrixList}>{matrices.map(matrix => <article key={matrix.id} style={{ '--matrix-color': matrix.color } as React.CSSProperties}><header><i /><div><b>{matrix.name}</b><small>{matrix.matrix_type === 'pipeline' ? `${matrix.definition.steps?.length ?? 0} pipeline steps` : `${matrix.definition.factors?.length ?? 0} conditions`} · NFL only</small></div><Pressable type="button" aria-label={`${matrix.enabled ? 'Disable' : 'Enable'} ${matrix.name}`} aria-pressed={matrix.enabled} onClick={() => mutate(matrix.id, () => request(`/api/nfl-matrices/${matrix.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !matrix.enabled }) }))}>{matrix.enabled ? <Check size={14} /> : <X size={14} />}</Pressable></header><footer><Pressable type="button" onClick={() => void copyCode(matrix.element_code)}><Copy size={12} /> {matrix.element_code}</Pressable><Pressable type="button" onClick={() => setEditor({ matrix })}><SlidersHorizontal size={12} /> Edit</Pressable><Pressable type="button" onClick={() => mutate(`publish-${matrix.id}`, () => request('/api/nfl-matrix-marketplace', { method: 'POST', body: JSON.stringify({ matrix_id: matrix.id }) }))}><Share2 size={12} /> Publish</Pressable><Pressable type="button" aria-label={`Delete ${matrix.name}`} onClick={() => mutate(`delete-${matrix.id}`, () => request(`/api/nfl-matrices/${matrix.id}`, { method: 'DELETE' }))}><Trash2 size={12} /></Pressable></footer></article>)}</div>
            {!loadingMatrices && !matrices.length ? <div className={styles.emptyState}><Grid3X3 size={26} /><b>No NFL Matrices yet</b><span>Create one from NFL scores, usage, tracking, team context, or any posted player market.</span></div> : null}
            <div className={styles.importBox}><label><Clipboard size={14} /> Import NFL Element Code</label><div><input data-ss-research-field="" aria-label="NFL Element Code" value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="NFL-XXXXXXXX" /><Pressable type="button" disabled={!code.trim() || busy === 'import'} onClick={() => mutate('import', () => request('/api/nfl-matrices/import', { method: 'POST', body: JSON.stringify({ element_code: code }) }))}>Import</Pressable></div></div>
          </> : <div className={styles.matrixList}>{listings.map(listing => <article key={listing.id} style={{ '--matrix-color': listing.color } as React.CSSProperties}><header><i /><div><b>{listing.title}</b><small>{listing.matrix_type} · {listing.copy_count} adds</small></div></header>{listing.description ? <p>{listing.description}</p> : null}<footer><Pressable type="button" onClick={() => mutate(`community-${listing.id}`, () => request(`/api/nfl-matrix-marketplace/${listing.id}/import`, { method: 'POST' }))}><Plus size={12} /> Add to NFL Matrices</Pressable></footer></article>)}{!loadingCommunity && !listings.length ? <div className={styles.emptyState}><Share2 size={26} /><b>No NFL community posts yet</b><span>Publish one of your NFL Matrices from the My NFL Matrices tab.</span></div> : null}</div>}
          {message ? <div className={styles.message} role="status" aria-live="polite">{message}</div> : null}
        </div>
      </ModalSurface>
      {editor ? <MatrixEditor initial={editor.matrix} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); void refresh() }} /> : null}
    </>
  )
}
