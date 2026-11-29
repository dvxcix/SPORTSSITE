export const nativeUltimateCampaignTable = 'native_ultimate_campaign'

type CampaignCopy = {
  title: string
  message: string
  startsAt: string
  endsAt: string
  enabled: boolean
}

export type NativeUltimateCampaign = CampaignCopy & { id: string; revision: string }

const identifier = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/

function utcDate(value: unknown) {
  if (typeof value !== 'string' || !isoDate.test(value)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  const iso = date.toISOString()
  return iso.slice(0, 19) === value.slice(0, 19) ? iso : null
}

export function ultimateCampaignCopy(input: unknown): CampaignCopy | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const fields = input as Record<string, unknown>
  const title = typeof fields.title === 'string' && fields.title.length <= 64 ? fields.title.trim() : ''
  const message = typeof fields.message === 'string' && fields.message.length <= 180 ? fields.message.trim() : null
  const startsAt = utcDate(fields.startsAt)
  const endsAt = utcDate(fields.endsAt)
  if (!title || message === null || !startsAt || !endsAt || startsAt >= endsAt || typeof fields.enabled !== 'boolean') {
    return null
  }
  return { title, message, startsAt, endsAt, enabled: fields.enabled }
}

export function decodeUltimateCampaign(raw: unknown): NativeUltimateCampaign | null {
  if (typeof raw !== 'string' || raw.length > 8192) return null
  try {
    const value = JSON.parse(raw)
    const copy = ultimateCampaignCopy(value)
    return copy && typeof value.id === 'string' && identifier.test(value.id)
      && typeof value.revision === 'string' && identifier.test(value.revision)
      ? { ...copy, id: value.id, revision: value.revision } : null
  } catch {
    return null
  }
}

export function activeUltimateCampaign(value: NativeUltimateCampaign | null, now = Date.now()) {
  if (!value?.enabled || now < Date.parse(value.startsAt) || now >= Date.parse(value.endsAt)) return null
  const { id, title, message, startsAt, endsAt } = value
  return { id, title, message, startsAt, endsAt }
}
