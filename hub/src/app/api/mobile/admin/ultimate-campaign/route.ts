import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { decodeUltimateCampaign, nativeUltimateCampaignTable, ultimateCampaignCopy } from '@/lib/nativeUltimateCampaign'
import { adminDecisionActor } from '@/lib/supabase/adminDecisionActor'

const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const changed = () => reply({ error: 'This campaign changed. Reload it before saving.' }, 409)

export async function GET(request: Request) {
  const actor = await adminDecisionActor(request)
  if (actor.error) return actor.error
  const { data, error } = await actor.admin.from(nativeUltimateCampaignTable).select('value').eq('id', true).maybeSingle()
  if (error) return reply({ error: 'Campaign unavailable' }, 503)
  const campaign = decodeUltimateCampaign(data?.value)
  if (data && !campaign) return reply({ error: 'Campaign data could not be read' }, 503)
  return reply({ campaign })
}

export async function PATCH(request: Request) {
  const actor = await adminDecisionActor(request)
  if (actor.error) return actor.error
  const body = await request.json().catch(() => null)
  const draft = ultimateCampaignCopy(body)
  const expectedRevision = body?.expectedRevision ?? null
  if (!draft || !(expectedRevision === null || typeof expectedRevision === 'string')) {
    return reply({ error: 'Check the campaign name, message and schedule.' }, 400)
  }

  const { data, error } = await actor.admin.from(nativeUltimateCampaignTable).select('value').eq('id', true).maybeSingle()
  if (error) return reply({ error: 'Campaign unavailable' }, 503)
  const current = decodeUltimateCampaign(data?.value)
  if (data && !current) return reply({ error: 'Campaign data could not be read' }, 503)
  if ((current?.revision ?? null) !== (typeof expectedRevision === 'string' ? expectedRevision.toLowerCase() : null)) return changed()

  const campaign = { ...draft, id: current?.id ?? randomUUID(), revision: randomUUID() }
  // Publishing a new schedule gives the new campaign its own local dismissal.
  if (current && (draft.startsAt !== current.startsAt || draft.endsAt !== current.endsAt)) campaign.id = randomUUID()
  const value = JSON.stringify(campaign)
  const result = data
    ? await actor.admin.from(nativeUltimateCampaignTable).update({ value }).eq('id', true)
      .eq('value', data.value).select('id').maybeSingle()
    : await actor.admin.from(nativeUltimateCampaignTable).insert({ id: true, value }).select('id').maybeSingle()
  if (result.error?.code === '23505' || (!result.error && !result.data)) return changed()
  if (result.error) return reply({ error: 'Campaign could not be saved' }, 503)
  return reply({ campaign })
}
