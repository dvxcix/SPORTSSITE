'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { useMemo, useRef, useState } from 'react'
import { BookmarkPlus, Check, FileText, Grid2X2, Layers3, LoaderCircle, Pencil, Pin, Plus, Save, Search, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { WorkspaceCollaboration } from './WorkspaceCollaboration'
import { WorkspaceMarketCard } from './WorkspaceMarketCard'
import styles from './ResearchWorkspaceClient.module.css'
import { LinkifiedText } from '@/components/social/LinkifiedText'
import { SlateEdgeEvidenceCard } from '@/components/social/SlateEdgeEvidenceCard'
import { isSlateEdgeEvidence, type SlateEdgeEvidence } from '@/lib/slateEdgeEvidence'
import { useFeedback } from '@/components/ui/FeedbackProvider'

type SavedItem = {
  id: string; sport: string; game_pk: string | null; game_date: string | null; mlb_id: number | null
  player_name: string; team: string | null; position: string | null; bats: string | null; headshot_url: string | null
  prop_key: string; prop_label: string; line: string | null; book: string | null; odds: number | null
  odds_by_book: Record<string, number> | null; notes: string | null; status: string; created_at: string; updated_at: string
}
type Matrix = { id: string; name: string; color: string | null; element_code: string | null }
type Workspace = { id: string; user_id: string; name: string; description: string; sport: string | null; watchlist_item_ids: string[]; mlb_matrix_ids: string[]; nfl_matrix_ids: string[]; created_at: string; updated_at: string }
type Note = { id: string; title: string; body: string; sport: string | null; game_id: string | null; tags: string[]; pinned: boolean; created_at: string; updated_at: string }
type EvidenceItem = { id: string; workspace_id: string; added_by: string; item_type: string; title: string; source_path: string; payload: SlateEdgeEvidence; created_at: string }

function displayOdds(value: number | null) { return value == null ? '—' : value > 0 ? `+${value}` : String(value) }
export function ResearchWorkspaceClient({ userId, showMlb, initialItems, initialMlbMatrices, initialNflMatrices, initialWorkspaces, initialNotes, initialEvidenceItems }: {
  userId: string; showMlb: boolean; initialItems: SavedItem[]; initialMlbMatrices: Matrix[]; initialNflMatrices: Matrix[]; initialWorkspaces: Workspace[]; initialNotes: Note[]; initialEvidenceItems: EvidenceItem[]
}) {
  const db = useMemo(() => createClient(), [])
  const { confirm } = useFeedback()
  const visibleItemIds = new Set(initialItems.map(item => item.id))
  const visibleSelection = (workspace: Workspace | undefined) => (workspace?.watchlist_item_ids ?? []).filter(id => visibleItemIds.has(id)).slice(0, 4)
  const selectionBaseline = useRef(new Map(initialWorkspaces.map(workspace => [workspace.id, visibleSelection(workspace)])))
  const [workspaces, setWorkspaces] = useState(initialWorkspaces)
  const [notes, setNotes] = useState(initialNotes)
  const [activeId, setActiveId] = useState(initialWorkspaces[0]?.id ?? '')
  const [draftIds, setDraftIds] = useState<string[]>(visibleSelection(initialWorkspaces[0]))
  const [mlbMatrixIds, setMlbMatrixIds] = useState<string[]>(initialWorkspaces[0]?.mlb_matrix_ids ?? [])
  const [nflMatrixIds, setNflMatrixIds] = useState<string[]>(initialWorkspaces[0]?.nfl_matrix_ids ?? [])
  const [query, setQuery] = useState('')
  const [newName, setNewName] = useState('')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [noteSport, setNoteSport] = useState('')
  const [editingNoteId, setEditingNoteId] = useState('')
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [compareWindow, setCompareWindow] = useState<'l1' | 'l3' | 'l5' | 'l10'>('l10')

  const active = workspaces.find(workspace => workspace.id === activeId) ?? null
  const activeEvidence = initialEvidenceItems.filter(item => item.workspace_id === activeId && isSlateEdgeEvidence(item.payload))
  const compared = draftIds.map(id => initialItems.find(item => item.id === id)).filter(Boolean) as SavedItem[]
  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return initialItems
    return initialItems.filter(item => `${item.player_name} ${item.team ?? ''} ${item.sport} ${item.prop_label} ${item.book ?? ''}`.toLowerCase().includes(needle))
  }, [initialItems, query])

  function chooseWorkspace(workspace: Workspace) {
    selectionBaseline.current.set(workspace.id, visibleSelection(workspace))
    setActiveId(workspace.id); setDraftIds(visibleSelection(workspace)); setMlbMatrixIds(workspace.mlb_matrix_ids); setNflMatrixIds(workspace.nfl_matrix_ids); setMessage('')
  }
  function toggleCompare(id: string) {
    setMessage('')
    setDraftIds(current => current.includes(id) ? current.filter(value => value !== id) : current.length < 4 ? [...current, id] : current)
    if (!draftIds.includes(id) && draftIds.length >= 4) setMessage('Compare Tray holds four markets. Remove one before adding another.')
  }
  function toggleMatrix(kind: 'mlb' | 'nfl', id: string) {
    const set = kind === 'mlb' ? setMlbMatrixIds : setNflMatrixIds
    set(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }
  async function createWorkspace() {
    const name = newName.trim()
    if (!name) return
    setBusy('create'); setMessage('')
    const { data, error } = await db.from('research_workspaces').insert({ user_id: userId, name, sport: 'MULTI', watchlist_item_ids: draftIds, mlb_matrix_ids: showMlb ? mlbMatrixIds : [], nfl_matrix_ids: nflMatrixIds }).select('id,user_id,name,description,sport,watchlist_item_ids,mlb_matrix_ids,nfl_matrix_ids,created_at,updated_at').single()
    setBusy('')
    if (error) { setMessage(error.code === '23505' ? 'A workspace with that name already exists.' : 'Workspace could not be created.'); return }
    selectionBaseline.current.set(data.id, [...draftIds])
    setWorkspaces(current => [data, ...current]); setActiveId(data.id); setMlbMatrixIds(data.mlb_matrix_ids ?? []); setNflMatrixIds(data.nfl_matrix_ids ?? []); setNewName(''); setMessage('Workspace created.')
  }
  async function saveWorkspace() {
    if (!active) { setMessage('Create a workspace to save this tray.'); return }
    // Preserve hidden, unavailable, and visible overflow entries while editing
    // the four selections this tray actually presents.
    const initiallyVisible = new Set(selectionBaseline.current.get(active.id) ?? visibleSelection(active))
    const savedIds = [...new Set([...active.watchlist_item_ids.filter(id => !initiallyVisible.has(id)), ...draftIds])]
    setBusy('save'); setMessage('')
    const before = workspaces
    setWorkspaces(current => current.map(workspace => workspace.id === active.id ? { ...workspace, watchlist_item_ids: savedIds, mlb_matrix_ids: mlbMatrixIds, nfl_matrix_ids: nflMatrixIds, updated_at: new Date().toISOString() } : workspace))
    const { error } = await db.rpc('save_research_workspace_board', { p_workspace_id: active.id, p_watchlist_item_ids: savedIds, p_mlb_matrix_ids: mlbMatrixIds, p_nfl_matrix_ids: nflMatrixIds })
    setBusy('')
    if (error) { setWorkspaces(before); setMessage('Changes could not be saved.'); return }
    selectionBaseline.current.set(active.id, [...draftIds])
    setMessage('Workspace saved.')
  }
  async function deleteWorkspace() {
    if (!active) return
    if (!await confirm({ title: 'Delete workspace?', message: `Delete “${active.name}” and its workspace board? Your saved markets and private notes will remain.`, confirmLabel: 'Delete workspace', tone: 'warning' })) return
    setBusy('delete'); setMessage('')
    const { error } = await db.from('research_workspaces').delete().eq('id', active.id).eq('user_id', userId)
    setBusy('')
    if (error) { setMessage('Workspace could not be deleted.'); return }
    const remaining = workspaces.filter(workspace => workspace.id !== active.id)
    selectionBaseline.current.delete(active.id)
    if (remaining[0]) selectionBaseline.current.set(remaining[0].id, visibleSelection(remaining[0]))
    setWorkspaces(remaining); setActiveId(remaining[0]?.id ?? ''); setDraftIds(visibleSelection(remaining[0])); setMlbMatrixIds(remaining[0]?.mlb_matrix_ids ?? []); setNflMatrixIds(remaining[0]?.nfl_matrix_ids ?? []); setMessage('Workspace deleted.')
  }
  async function addNote() {
    const title = noteTitle.trim()
    if (!title) return
    setBusy('note'); setMessage('')
    const gameId = compared.length === 1 ? compared[0].game_pk : null
    const { data, error } = await db.from('research_notes').insert({ user_id: userId, title, body: noteBody.trim(), sport: noteSport || null, game_id: gameId, tags: [] }).select('id,title,body,sport,game_id,tags,pinned,created_at,updated_at').single()
    setBusy('')
    if (error) { setMessage('Note could not be saved.'); return }
    setNotes(current => [data, ...current]); setNoteTitle(''); setNoteBody(''); setMessage('Note saved.')
  }
  async function togglePin(note: Note) {
    setNotes(current => current.map(item => item.id === note.id ? { ...item, pinned: !item.pinned } : item).sort((a, b) => Number(b.pinned) - Number(a.pinned)))
    const { error } = await db.from('research_notes').update({ pinned: !note.pinned }).eq('id', note.id).eq('user_id', userId)
    if (error) setNotes(current => current.map(item => item.id === note.id ? note : item))
  }
  function editNote(note: Note) { setEditingNoteId(note.id); setEditTitle(note.title); setEditBody(note.body); setMessage('') }
  async function saveNote(note: Note) {
    const title = editTitle.trim()
    if (!title) return
    setBusy(`edit-${note.id}`)
    const before = notes
    const updated = { ...note, title, body: editBody.trim(), updated_at: new Date().toISOString() }
    setNotes(current => current.map(item => item.id === note.id ? updated : item))
    const { error } = await db.from('research_notes').update({ title, body: editBody.trim() }).eq('id', note.id).eq('user_id', userId)
    setBusy('')
    if (error) { setNotes(before); setMessage('Note changes could not be saved.'); return }
    setEditingNoteId(''); setMessage('Note updated.')
  }
  async function deleteNote(note: Note) {
    if (!await confirm({ title: 'Delete note?', message: `Permanently delete “${note.title}”?`, confirmLabel: 'Delete note', tone: 'warning' })) return
    const before = notes; setNotes(current => current.filter(item => item.id !== note.id))
    const { error } = await db.from('research_notes').delete().eq('id', note.id).eq('user_id', userId)
    if (error) { setNotes(before); setMessage('Note could not be deleted.') }
  }

  return <div className={styles.layout}>
    <aside className={styles.sidebar}>
      <div className={styles.panelHeader}><div><span className={styles.eyebrow}>Saved views</span><h2>Workspaces</h2></div><Grid2X2 size={18}/></div>
      <div className={styles.createRow}><input data-ss-research-field="" value={newName} onChange={event => setNewName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void createWorkspace() }} placeholder="Workspace name" maxLength={64} aria-label="New workspace name"/><Pressable type="button" onClick={() => void createWorkspace()} disabled={!newName.trim() || busy === 'create'} aria-label="Create workspace">{busy === 'create' ? <LoaderCircle className={styles.spin} size={16}/> : <Plus size={16}/>}</Pressable></div>
      <div className={styles.workspaceList}>{workspaces.map(workspace => <Pressable type="button" key={workspace.id} className={workspace.id === activeId ? styles.workspaceActive : styles.workspaceButton} onClick={() => chooseWorkspace(workspace)}><span>{workspace.name}</span><small>{workspace.watchlist_item_ids.filter(id => visibleItemIds.has(id)).length} compared{workspace.user_id !== userId ? ' · shared' : ''}</small></Pressable>)}{!workspaces.length && <div className={styles.emptyMini}>Build your first saved research view.</div>}</div>
      <div className={styles.matrixSection}><span className={styles.eyebrow}>Attached Matrices</span>{initialMlbMatrices.map(matrix => <MatrixToggle key={matrix.id} matrix={matrix} checked={mlbMatrixIds.includes(matrix.id)} onClick={() => toggleMatrix('mlb', matrix.id)} sport="MLB"/>)}{initialNflMatrices.map(matrix => <MatrixToggle key={matrix.id} matrix={matrix} checked={nflMatrixIds.includes(matrix.id)} onClick={() => toggleMatrix('nfl', matrix.id)} sport="NFL"/>)}{!initialMlbMatrices.length && !initialNflMatrices.length && <div className={styles.emptyMini}>Your Matrices will appear here.</div>}</div>
    </aside>

    <div className={styles.main}>
      <section className={styles.libraryPanel}>
        <div className={styles.panelHeader}><div><span className={styles.eyebrow}>Captured from live tools</span><h2>Evidence board</h2></div><Layers3 size={18}/></div>
        {activeEvidence.length ? <div className={styles.evidenceList}>{activeEvidence.map(item => <SlateEdgeEvidenceCard key={item.id} evidence={item.payload}/>)}</div> : <div className={styles.emptyTray}><Layers3 size={25}/><strong>No captured reads yet</strong><span>Use Share in Slate Edge to pin the exact board evidence here.</span></div>}
      </section>
      <section className={styles.comparePanel}>
        <div className={styles.panelHeader}><div><span className={styles.eyebrow}>Saved context · up to four markets</span><h2>Compare Tray</h2></div><div className={styles.headerActions}><div className={styles.windowPicker} role="group" aria-label="Compare data window">{(['l1','l3','l5','l10'] as const).map(value => <Pressable type="button" key={value} data-active={compareWindow === value} onClick={() => setCompareWindow(value)}>{value.toUpperCase()}</Pressable>)}</div><span>{compared.length}/4</span><Pressable type="button" onClick={() => void saveWorkspace()} disabled={busy === 'save'}>{busy === 'save' ? <LoaderCircle className={styles.spin} size={15}/> : <Save size={15}/>}Save</Pressable>{active?.user_id === userId && <Pressable className={styles.dangerButton} type="button" onClick={() => void deleteWorkspace()} disabled={busy === 'delete'} aria-label="Delete workspace"><Trash2 size={15}/></Pressable>}</div></div>
        {compared.length ? <div className={styles.compareGrid}>{compared.map(item => <WorkspaceMarketCard key={item.id} item={item} windowKey={compareWindow} onRemove={() => toggleCompare(item.id)} />)}</div> : <div className={styles.emptyTray}><BookmarkPlus size={25}/><strong>Add saved markets to compare</strong><span>Select items from the library below.</span></div>}
      </section>

      <section className={styles.libraryPanel}>
        <div className={styles.panelHeader}><div><span className={styles.eyebrow}>Watchlist library</span><h2>Saved markets</h2></div><label className={styles.search}><Search size={15}/><input data-ss-research-field="" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search players or markets" aria-label="Search saved markets"/></label></div>
        <div className={styles.itemList}>{filteredItems.map(item => { const selected = draftIds.includes(item.id); return <Pressable type="button" key={item.id} className={selected ? styles.itemSelected : styles.itemButton} onClick={() => toggleCompare(item.id)} aria-pressed={selected}><PlayerAvatar sport={item.sport} headshot={item.headshot_url} teamAbbr={item.team} name={item.player_name} size={34}/><span className={styles.itemIdentity}><strong>{item.player_name}</strong><small>{item.sport} · {item.team ?? '—'} · {item.prop_label}</small></span><span className={styles.itemPrice}>{item.line || displayOdds(item.odds)}</span><span className={styles.selectMark}>{selected ? <Check size={14}/> : <Plus size={14}/>}</span></Pressable> })}{!filteredItems.length && <div className={styles.emptyMini}>No saved markets match this search.</div>}</div>
      </section>
    </div>

    <aside className={styles.notesPanel}>
      {active ? <WorkspaceCollaboration workspace={active} userId={userId} /> : null}
      <div className={styles.panelHeader}><div><span className={styles.eyebrow}>Private</span><h2>Notebook</h2></div><FileText size={18}/></div>
      <div className={styles.noteComposer}><input data-ss-research-field="" value={noteTitle} onChange={event => setNoteTitle(event.target.value)} placeholder="Note title" maxLength={100} aria-label="Note title"/><textarea data-ss-research-field="" value={noteBody} onChange={event => setNoteBody(event.target.value)} placeholder="Capture the read…" maxLength={10000} aria-label="Note body"/><div><SelectField branding="sport" value={noteSport} onChange={event => setNoteSport(event.target.value)} aria-label="Note sport"><option value="">Any sport</option>{showMlb && <option value="MLB">MLB</option>}<option value="NFL">NFL</option><option value="NBA">NBA</option></SelectField><Pressable type="button" onClick={() => void addNote()} disabled={!noteTitle.trim() || busy === 'note'}>{busy === 'note' ? <LoaderCircle className={styles.spin} size={15}/> : <Plus size={15}/>}Add</Pressable></div></div>
      <div className={styles.notesList}>{notes.map(note => <article className={styles.noteCard} key={note.id}>{editingNoteId === note.id ? <div className={styles.noteEditor}><input data-ss-research-field="" value={editTitle} onChange={event => setEditTitle(event.target.value)} maxLength={100} aria-label="Edit note title"/><textarea data-ss-research-field="" value={editBody} onChange={event => setEditBody(event.target.value)} maxLength={10000} aria-label="Edit note body"/><div><Pressable type="button" onClick={() => setEditingNoteId('')}>Cancel</Pressable><Pressable type="button" onClick={() => void saveNote(note)} disabled={!editTitle.trim() || busy === `edit-${note.id}`}>{busy === `edit-${note.id}` ? <LoaderCircle className={styles.spin} size={14}/> : <Save size={14}/>}Save</Pressable></div></div> : <><div className={styles.noteTop}><div><strong>{note.title}</strong>{note.sport && <span>{note.sport}</span>}</div><div><Pressable type="button" onClick={() => editNote(note)} aria-label="Edit note"><Pencil size={14}/></Pressable><Pressable type="button" onClick={() => void togglePin(note)} className={note.pinned ? styles.pinned : ''} aria-label={note.pinned ? 'Unpin note' : 'Pin note'}><Pin size={14}/></Pressable><Pressable type="button" onClick={() => void deleteNote(note)} aria-label="Delete note"><Trash2 size={14}/></Pressable></div></div>{note.body && <p><LinkifiedText text={note.body} /></p>}<time>{new Date(note.updated_at).toLocaleDateString('en-US', {timeZone:'UTC'})}</time></>}</article>)}{!notes.length && <div className={styles.emptyMini}>Your private research notes will stay here.</div>}</div>
      {message && <div className={styles.message} role="status">{message}</div>}
    </aside>
  </div>
}

function MatrixToggle({ matrix, checked, onClick, sport }: { matrix: Matrix; checked: boolean; onClick: () => void; sport: string }) {
  return <Pressable type="button" className={checked ? styles.matrixActive : styles.matrixButton} onClick={onClick} aria-pressed={checked}><span className={styles.matrixDot} style={{ background: matrix.color || '#a7ff3f' }}/><span><strong>{matrix.name}</strong><small>{sport}{matrix.element_code ? ` · ${matrix.element_code}` : ''}</small></span>{checked && <Check size={14}/>}</Pressable>
}
