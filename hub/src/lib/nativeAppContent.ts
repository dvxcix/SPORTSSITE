export const nativeAppContentTable = 'native_app_content'

const copyKeys = [
  'tourGames', 'tourResearch', 'tourScan', 'tourCommunity', 'tourCreators', 'tourInbox',
  'setupProfile', 'setupTeams', 'setupPrivacy', 'setupAlerts', 'signIn',
] as const
const surfaces = ['feed', 'research', 'community', 'inbox', 'you'] as const
const icons = ['surge', 'news', 'basketball', 'football', 'baseball', 'community', 'gift'] as const
const accents = ['brand', 'blue', 'gold', 'purple'] as const
const layouts = ['compact', 'card'] as const
const destinations = ['feed', 'research', 'nbaOdds', 'nflOdds', 'community', 'inbox', 'you', 'memberships', 'walkthrough'] as const

type Copy = { title?: string; message?: string }
type Notice = {
  id: string
  title: string
  message: string
  icon: typeof icons[number]
  accent: typeof accents[number]
  layout: typeof layouts[number]
  destination?: typeof destinations[number]
  startsAt?: string
  endsAt?: string
}

export type NativeAppContent = {
  version: 1
  copy: Partial<Record<typeof copyKeys[number], Copy>>
  notices: Partial<Record<typeof surfaces[number], Notice>>
}

export const emptyNativeAppContent: NativeAppContent = { version: 1, copy: {}, notices: {} }

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null
}

function only<T extends string>(value: Record<string, unknown>, keys: readonly T[]) {
  const allowed = new Set<string>(keys)
  return Object.keys(value).every(key => allowed.has(key))
}

function choice<T extends string>(value: unknown, choices: readonly T[]): value is T {
  return typeof value === 'string' && choices.some(item => item === value)
}

// Undefined is an intentional fallback and null signals invalid input.
function copyText(value: unknown, limit: number): string | undefined | null {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0009\u000b-\u001f]/.test(value)) return null
  return value.trim() || undefined
}

function utc(value: unknown): string | undefined | null {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !isoDate.test(value)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  const canonical = date.toISOString()
  return canonical.slice(0, 19) === value.slice(0, 19) ? canonical : null
}

function readCopy(value: unknown): Copy | null {
  const fields = record(value)
  if (!fields || !only(fields, ['title', 'message'])) return null
  const title = copyText(fields.title, 64)
  const message = copyText(fields.message, 220)
  if (title === null || message === null) return null
  return { ...(title ? { title } : {}), ...(message ? { message } : {}) }
}

function readNotice(value: unknown): Notice | null {
  const fields = record(value)
  if (!fields || !only(fields, ['id', 'title', 'message', 'icon', 'accent', 'layout', 'destination', 'startsAt', 'endsAt'])) return null
  const { id, icon, accent, layout, destination } = fields
  const title = copyText(fields.title, 64)
  const message = copyText(fields.message, 160)
  const startsAt = utc(fields.startsAt)
  const endsAt = utc(fields.endsAt)
  if (typeof id !== 'string' || !uuid.test(id) || !title || !message || !choice(icon, icons) ||
      !choice(accent, accents) || !choice(layout, layouts) ||
      (destination !== undefined && !choice(destination, destinations)) ||
      startsAt === null || endsAt === null || (startsAt && endsAt && startsAt >= endsAt)) return null
  return {
    id: id.toLowerCase(), title, message, icon, accent, layout,
    ...(destination ? { destination } : {}), ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}),
  }
}

export function validateNativeAppContent(input: unknown): NativeAppContent | null {
  const value = record(input)
  if (!value || value.version !== 1 || !only(value, ['version', 'copy', 'notices'])) return null
  const copyInput = record(value.copy)
  const noticeInput = record(value.notices)
  if (!copyInput || !noticeInput || !only(copyInput, copyKeys) || !only(noticeInput, surfaces)) return null
  const copy: NativeAppContent['copy'] = {}
  const notices: NativeAppContent['notices'] = {}
  for (const key of copyKeys) {
    if (!(key in copyInput)) continue
    const entry = readCopy(copyInput[key])
    if (!entry) return null
    if (entry.title || entry.message) copy[key] = entry
  }
  for (const key of surfaces) {
    if (!(key in noticeInput)) continue
    const entry = readNotice(noticeInput[key])
    if (!entry) return null
    notices[key] = entry
  }
  return { version: 1, copy, notices }
}

export function nativeAppContentAt(content: NativeAppContent, time: number): NativeAppContent {
  const notices: NativeAppContent['notices'] = {}
  for (const surface of surfaces) {
    const notice = content.notices[surface]
    if (notice && (!notice.startsAt || Date.parse(notice.startsAt) <= time) &&
        (!notice.endsAt || time < Date.parse(notice.endsAt))) notices[surface] = notice
  }
  return { ...content, notices }
}

export type NativeAppContentChange =
  | { operation: 'saveDraft' | 'publish'; revision: string; content: NativeAppContent }
  | { operation: 'restorePrevious'; revision: string }

export function parseNativeAppContentChange(input: unknown): NativeAppContentChange | null {
  const value = record(input)
  if (!value || !only(value, ['operation', 'revision', 'content']) ||
      typeof value.revision !== 'string' || !uuid.test(value.revision)) return null
  const revision = value.revision.toLowerCase()
  if (value.operation === 'restorePrevious') {
    return value.content === undefined ? { operation: value.operation, revision } : null
  }
  if (value.operation !== 'saveDraft' && value.operation !== 'publish') return null
  const content = validateNativeAppContent(value.content)
  return content ? { operation: value.operation, revision, content } : null
}

type PublishedState = { published: NativeAppContent; previous: NativeAppContent | null }

export function nativeAppContentWrite(change: NativeAppContentChange, current: PublishedState, now: string) {
  switch (change.operation) {
    case 'saveDraft': return { draft: change.content }
    case 'publish': return { draft: change.content, published: change.content, previous: current.published, published_at: now }
    case 'restorePrevious': return current.previous && {
      published: current.previous, previous: current.published, published_at: now,
    }
  }
}
