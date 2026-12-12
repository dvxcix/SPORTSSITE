'use client'

import journey from '@/components/social/MemberJourney.module.css'
import { Pressable } from '@/components/ui/Pressable'
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { BookLogo } from '@/components/BookLogo'
import { type WatchlistItem } from '@/lib/watchlist'
import { useWatchlist } from '@/context/WatchlistContext'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { PostBetModal } from './PostBetModal'
import { ShareWatchlistModal } from './ShareWatchlistModal'
import { useDraggableFab } from '@/lib/useDraggableFab'
import { CheckCircle2, Share2, Star, Trash2, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { useAuth } from '@/context/AuthContext'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { watchlistPlayerHref } from '@/lib/watchlistPlayerHref'

const oStr = (v: number | null | undefined) => v != null ? (v > 0 ? `+${v}` : String(v)) : '—'

function WatchlistRow({ item, wl, selectMode, selected, onToggleSelect, onPostSingle }: {
  item: WatchlistItem; wl: ReturnType<typeof useWatchlist>
  selectMode: boolean; selected: boolean
  onToggleSelect: (id: string) => void
  onPostSingle: (item: WatchlistItem) => void
}) {
  const [removing, setRemoving] = useState(false)
  const playerHref = watchlistPlayerHref(item)

  return (
    <div className="ss-watchlist-row" data-status={item.status} style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
      borderBottom: '1px solid var(--border)',
      background: selected ? 'var(--accent-dim)' : 'transparent',
    }}>
      {selectMode && item.status === 'pending' && (
        <label className="ss-watchlist-select" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',minWidth:44,minHeight:44,flexShrink:0}}><input
          type="checkbox"
          aria-label={`Select ${item.player_name}: ${item.prop_label}`}
          checked={selected}
          onChange={() => onToggleSelect(item.id)}
          style={{ width: 16, height: 16, flexShrink: 0, accentColor: 'var(--accent)', cursor: 'pointer' }}
        /></label>
      )}
      <PlayerAvatar
        headshot={item.headshot_url}
        teamLogo={sportTeamLogoUrl(item.sport, item.team)}
        teamAbbr={item.team}
        sport={item.sport}
        name={item.player_name}
        size={44}
        showTeam={!!sportTeamLogoUrl(item.sport, item.team)}
      />
      <div className="ss-watchlist-copy" style={{ flex: 1, minWidth: 0 }}>
        {playerHref ? (
          <Link
            href={playerHref}
            className="ss-watchlist-player" style={{ display: 'block', color: 'var(--text-1)', textDecoration: 'none', width: 'fit-content', maxWidth: '100%' }}
          >
            {item.player_name} {item.sport.toLowerCase() !== 'nba' && item.team && <span style={{ color: 'var(--text-3)', fontWeight: 600 }}>· {item.team}</span>}
          </Link>
        ) : (
          <div className="ss-watchlist-player">
            {item.player_name} {item.sport.toLowerCase() !== 'nba' && item.team && <span style={{ color: 'var(--text-3)', fontWeight: 600 }}>· {item.team}</span>}
          </div>
        )}
        <div className="ss-watchlist-market">{item.prop_label}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
          {item.book && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text-2)', background: 'var(--surface-2)', borderRadius: 5, padding: '2px 6px' }}>
              <BookLogo vendor={item.book} size={13} /> {oStr(item.odds)}
            </span>
          )}
          {Object.entries(item.odds_by_book || {}).filter(([b]) => b !== item.book).map(([book, odds]) => (
            <span key={book} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text-3)' }}>
              <BookLogo vendor={book} size={11} /> {oStr(odds)}
            </span>
          ))}
        </div>
        {item.status === 'posted' && (
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-2)', marginTop: 4 }}>Posted to Feed</div>
        )}
      </div>
      {!selectMode && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {item.status === 'pending' && (
            <Pressable
              onClick={() => onPostSingle(item)}
              style={{
                fontSize: 12, fontWeight: 600, padding: '5px 10px', borderRadius: 8, minHeight: 44, minWidth: 54,
                background: 'var(--accent-fill)', color: 'var(--accent-fg)', border: 'none', cursor: 'pointer',
              }}
            >
              Post
            </Pressable>
          )}
          <Pressable
            aria-label={`Remove ${item.player_name}: ${item.prop_label}`}
            disabled={removing}
            onClick={async () => { setRemoving(true); try { await wl.remove(item.id) } finally { setRemoving(false) } }}
            style={{
              display: 'grid', placeItems: 'center', padding: 0, borderRadius: 8, minHeight: 44, minWidth: 44,
              background: 'var(--surface-2)', color: 'var(--text-3)', border: '1px solid var(--border)', cursor: 'pointer',
            }}
          >
            <Trash2 size={15} aria-hidden="true" />
          </Pressable>
        </div>
      )}
    </div>
  )
}

export function WatchlistButton({ initialOpen = false }: { initialOpen?: boolean }) {
  const wl = useWatchlist()
  const { profile } = useAuth()
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const fab = useDraggableFab('wl-fab-pos')
  const [open, setOpen] = useState(initialOpen)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [modalLegs, setModalLegs] = useState<WatchlistItem[] | null>(null)
  const [postedId, setPostedId] = useState<string | null>(null)
  const [confirmingClearAll, setConfirmingClearAll] = useState(false)
  const [clearingAll, setClearingAll] = useState(false)
  const [sharing, setSharing] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener('ss:open-watchlist', show)
    return () => window.removeEventListener('ss:open-watchlist', show)
  }, [])

  if (!wl.signedIn) return null

  const visibleItems = wl.items.filter(i => mlbAccess || i.sport.toLowerCase() !== 'mlb')
  const pendingItems = visibleItems.filter(i => i.status === 'pending')
  const selectedItems = pendingItems.filter(i => selectedIds.has(i.id))
  const selectedBooks = new Set(selectedItems.map(i => i.book).filter(Boolean))
  const booksMismatch = selectedItems.length > 1 && selectedBooks.size > 1
  const allSelected = pendingItems.length > 0 && selectedItems.length === pendingItems.length

  function toggleSelect(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? new Set() : new Set(pendingItems.map(i => i.id)))
  }

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
  }

  function startPost(legs: WatchlistItem[]) {
    setPostedId(null)
    setModalLegs(legs)
  }

  async function clearAll() {
    setClearingAll(true)
    try {
      await wl.removeMany(pendingItems.map(i => i.id))
      setConfirmingClearAll(false)
      exitSelectMode()
    } finally {
      setClearingAll(false)
    }
  }

  return (
    <>
      <style>{`
        .wl-fab { position: fixed; right: 20px; bottom: calc(20px + env(safe-area-inset-bottom, 0px)); z-index: 50; }
        @media (max-width: 767px), (max-width: 1024px) and (any-pointer: coarse) { .wl-fab { bottom: calc(88px + env(safe-area-inset-bottom, 0px)); } }
      `}</style>
      <Pressable
        ref={fab.ref}
        className="wl-fab"
        title="Drag to move"
        onClick={() => setOpen(true)}
        {...fab.handlers}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '12px 16px', borderRadius: 999,
          background: 'var(--accent-fill)', color: 'var(--accent-fg)',
          border: 'none', cursor: 'grab',
          fontSize: 13, fontWeight: 700,
          boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
          userSelect: 'none',
          ...fab.style,
        }}
      >
        <span style={{ fontSize: 15 }}>★</span> Watchlist
        {pendingItems.length > 0 && (
          <span style={{
            background: 'rgba(var(--contrast-rgb),0.25)', borderRadius: 999, padding: '1px 7px', fontSize: 12,
          }}>{pendingItems.length}</span>
        )}
      </Pressable>

      <ModalSurface
        open={open && !modalLegs && !sharing}
        onClose={() => setOpen(false)}
        labelledBy="watchlist-panel-title"
        backdropStyle={{ position: 'fixed', inset: 0, background: 'var(--overlay)', zIndex: 'var(--layer-modal)', display: 'flex', justifyContent: 'flex-end', backdropFilter: 'blur(6px)' }}
        panelClassName={`ss-saved-research-drawer ${journey.saved}`}
        panelStyle={{
          width: 'min(420px, 100vw)', height: '100%', background: 'var(--bg)',
          borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column',
          animation: 'slideIn var(--motion-normal,200ms) ease-out', outline: 'none',
        }}
      >
            <style>{`@keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}`}</style>
            <div className="ss-saved-research-header" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', borderBottom: pendingItems.length > 0 ? 'none' : '1px solid var(--border)' }}>
              <h2 id="watchlist-panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 600, color: 'var(--text-1)' }}><Star size={18} aria-hidden="true" />Watchlist</h2>
              <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{pendingItems.length} pending</span>
              <Pressable type="button" data-modal-autofocus aria-label="Close watchlist" onClick={() => setOpen(false)} style={{ marginLeft: 'auto', minWidth: 44, minHeight: 44, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-2)', fontSize: 18, cursor: 'pointer' }}><X size={20} aria-hidden="true"/></Pressable>
            </div>
            {postedId && <div role="status" aria-atomic="true" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 12px 12px', padding: '8px 10px', border: '1px solid var(--border-2)', borderRadius: 9, background: 'var(--accent-dim)' }}>
              <CheckCircle2 size={17} color="var(--accent)" aria-hidden="true"/>
              <strong style={{ fontSize: 12, color: 'var(--text-1)' }}>Pick posted</strong>
              <Link href={`/posts/${encodeURIComponent(postedId)}`} onClick={() => setOpen(false)} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, marginLeft: 'auto', color: 'var(--accent)', fontSize: 12, fontWeight: 700 }}>View pick</Link>
              <Pressable type="button" aria-label="Dismiss posting confirmation" onClick={() => setPostedId(null)} style={{ display: 'grid', placeItems: 'center', minWidth: 44, minHeight: 44, border: 0, background: 'none', color: 'var(--text-3)', cursor: 'pointer' }}><X size={14}/></Pressable>
            </div>}
            {pendingItems.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px 12px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
                {!selectMode && (
                  <Pressable
                    onClick={() => setSharing(true)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
                      background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border-2)', cursor: 'pointer',
                    }}
                  >
                    <Share2 size={12} /> Share
                  </Pressable>
                )}
                {pendingItems.length >= 2 && (
                  <Pressable
                    onClick={() => selectMode ? exitSelectMode() : setSelectMode(true)}
                    style={{
                      fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
                      background: selectMode ? 'var(--surface-2)' : 'var(--accent-dim)',
                      color: selectMode ? 'var(--text-2)' : 'var(--accent)',
                      border: '1px solid var(--border-2)', cursor: 'pointer',
                    }}
                  >
                    {selectMode ? 'Cancel' : 'Build Parlay'}
                  </Pressable>
                )}
                {selectMode && (
                  <Pressable
                    onClick={toggleSelectAll}
                    style={{
                      fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
                      background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border-2)', cursor: 'pointer',
                    }}
                  >
                    {allSelected ? 'Deselect All' : 'Select All'}
                  </Pressable>
                )}
                {!selectMode && (
                  confirmingClearAll ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Remove all {pendingItems.length}?</span>
                      <Pressable
                        disabled={clearingAll}
                        onClick={clearAll}
                        style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6, background: 'var(--red-fill)', color: 'var(--on-status)', border: 'none', cursor: clearingAll ? 'default' : 'pointer', opacity: clearingAll ? 0.6 : 1 }}
                      >
                        {clearingAll ? 'Clearing…' : 'Yes, clear all'}
                      </Pressable>
                      <Pressable
                        disabled={clearingAll}
                        onClick={() => setConfirmingClearAll(false)}
                        style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6, background: 'var(--surface-2)', color: 'var(--text-2)', border: '1px solid var(--border-2)', cursor: 'pointer' }}
                      >
                        Cancel
                      </Pressable>
                    </div>
                  ) : (
                    <Pressable
                      onClick={() => setConfirmingClearAll(true)}
                      style={{
                        marginLeft: 'auto', fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
                        background: 'transparent', color: 'var(--text-3)', border: '1px solid var(--border-2)', cursor: 'pointer',
                      }}
                    >
                      Clear All
                    </Pressable>
                  )
                )}
              </div>
            )}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {wl.loading ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 12 }}>Loading…</div>
              ) : visibleItems.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 12 }}>
                  No picks saved yet.<br />Save an odds selection from a research board using its star button.
                </div>
              ) : (
                visibleItems.map(item => (
                  <WatchlistRow
                    key={item.id} item={item} wl={wl}
                    selectMode={selectMode} selected={selectedIds.has(item.id)}
                    onToggleSelect={toggleSelect}
                    onPostSingle={i => startPost([i])}
                  />
                ))
              )}
            </div>
            {selectMode && selectedItems.length > 0 && (
              <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}>
                {booksMismatch ? (
                  <p style={{ fontSize: 12, color: 'var(--red)', fontWeight: 600, marginBottom: 8 }}>
                    All parlay legs must be from the same sportsbook — you've selected {[...selectedBooks].join(', ')}.
                  </p>
                ) : (
                  <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>
                    {selectedItems.length} leg{selectedItems.length > 1 ? 's' : ''} selected{selectedItems.length === 1 ? ' — pick at least one more' : ''}
                  </p>
                )}
                <Pressable
                  disabled={booksMismatch || selectedItems.length < 2}
                  onClick={() => startPost(selectedItems)}
                  style={{
                    width: '100%', padding: '9px', borderRadius: 8, border: 'none',
                    background: booksMismatch || selectedItems.length < 2 ? 'var(--surface-3)' : 'var(--accent-fill)',
                    color: booksMismatch || selectedItems.length < 2 ? 'var(--text-3)' : 'var(--accent-fg)',
                    fontWeight: 700, fontSize: 12, cursor: booksMismatch || selectedItems.length < 2 ? 'not-allowed' : 'pointer',
                  }}
                >
                  Build {selectedItems.length}-Leg Parlay
                </Pressable>
              </div>
            )}
      </ModalSurface>

      {modalLegs && (
        <PostBetModal
          legs={modalLegs}
          onClose={() => setModalLegs(null)}
          onPosted={postId => { setPostedId(postId); exitSelectMode() }}
        />
      )}

      {sharing && <ShareWatchlistModal
        itemIds={pendingItems.map(item => item.id)}
        onClose={() => setSharing(false)}
        sport={pendingItems.length && pendingItems.every(item => item.sport.toLowerCase() === pendingItems[0].sport.toLowerCase())
          ? pendingItems[0].sport.toUpperCase() === 'NBA' ? 'NBA' : pendingItems[0].sport.toUpperCase() === 'NFL' ? 'NFL' : 'MLB'
          : null}
      />}
    </>
  )
}
