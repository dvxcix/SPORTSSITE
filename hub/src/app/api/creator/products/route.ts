import { NextRequest, NextResponse } from 'next/server'
import { creatorRouteAccount } from '@/lib/creatorRouteAccount'
import { createAdminClient } from '@/lib/supabase/admin'
import { PLATFORM_URL } from '@/lib/whopPlatform'
import { creatorWhop, getCreatorPaymentState } from '@/lib/creatorWhop'
import { creatorOfferPayload } from '@/lib/creatorCommerce'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
import { creatorDeliveryReady } from '@/lib/creatorWebhookConfig'
import { safeApiError } from '@/lib/safeApiError'
import { CreatorOfferError, setCreatorOfferStatus } from '@/lib/creatorOfferStatus'
import { creatorOfferProduct } from '@/lib/creatorOfferProduct'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const account = await creatorRouteAccount(request)
  if (account.error) return account.error
  const { userId } = account
  const admin = createAdminClient()
  const { data: profile } = await admin.from('users').select('username,whop_connected_company_id').eq('id', userId).single()
  if (!profile?.whop_connected_company_id || profile.username?.toLowerCase() === 'slipsurge') return NextResponse.json({ error: 'Finish Whop setup first.' }, { status: 409 })
  const body = await request.json().catch(() => null) as { requestId?: string; title?: string; description?: string; price?: number; productType?: string; billingDays?: number } | null
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const price = Number(body?.price)
  const billingDays = body?.billingDays ?? 30
  if (![7, 30, 90, 365].includes(billingDays)) return NextResponse.json({ error: 'Choose a supported billing interval or access duration.' }, { status: 400 })
  if (!body?.requestId || !UUID.test(body.requestId) || title.length < 2 || title.length > 80 || !Number.isFinite(price) || price < 1 || price > 10_000 || Math.abs(price*100-Math.round(price*100))>0.000001 || !['membership', 'one_time'].includes(body.productType || '')) return NextResponse.json({ error: 'Enter an offer name, billing type and a price from $1 to $10,000 with at most two decimal places.' }, { status: 400 })
  const rate = await consumeServerRateLimit(userId, 'creator_product_create', 20, 3600)
  if (!rate.available || !rate.allowed) return NextResponse.json({ error: 'Please wait before creating another offer.' }, { status: rate.available ? 429 : 503 })
  try {
    if (!await creatorDeliveryReady(admin)) return NextResponse.json({ error: 'SlipSurge creator payments need a connection check. Please try again later.' }, { status: 503 })
    if (!(await getCreatorPaymentState(profile.whop_connected_company_id)).canCharge) return NextResponse.json({ error: 'Whop must approve payment collection before you can create a paid offer.' }, { status: 409 })
    const { data: previous, error: lookupError } = await admin.from('creator_products').select('*').eq('id', body.requestId).maybeSingle()
    if (lookupError) throw new Error('Offer lookup failed')
    if (previous && previous.creator_id !== userId) return NextResponse.json({ error: 'Offer not found.' }, { status: 404 })
    if (previous?.status === 'archived') return NextResponse.json({ error: 'This offer is archived. Create a new membership to continue.' }, { status: 409 })
    let product = previous
    if (!product) {
      const { data: inserted, error } = await admin.from('creator_products').insert({
        id: body.requestId, creator_id: userId, title, description: typeof body.description === 'string' ? body.description.trim().slice(0, 1000) || null : null,
        product_type: body.productType, billing_period_days: billingDays, price: Math.round(price * 100) / 100,
        platform_fee_amount: 0, status: 'draft',
      }).select('*').single()
      if (error?.code === '23505') return NextResponse.json({ error: 'This offer is being saved. Retry in a moment with the same form.' }, { status: 409 })
      if (error || !inserted) throw new Error('Offer could not be saved')
      product = inserted
    }
    if (!product.whop_plan_id) {
      const whopProductId=await creatorOfferProduct(product,profile.whop_connected_company_id)
      if(product.whop_product_id!==whopProductId){
        const {error}=await admin.from('creator_products').update({whop_product_id:whopProductId,updated_at:new Date().toISOString()}).eq('id',product.id).eq('creator_id',userId)
        if(error)throw new Error('Creator product could not be linked')
      }
      // Keep the draft and immutable provider request after any timeout. A retry resumes the same offer.
      const checkout = await creatorWhop<{ id: string; variant?: { id: string; product_id?: string | null } | null }>('/checkout_configurations', creatorOfferPayload({
        accountId: profile.whop_connected_company_id, productId: product.id, whopProductId, creatorId: userId, title: product.title, description: product.description,
        price: Number(product.price), recurring: product.product_type === 'membership', billingDays: product.billing_period_days ?? 30,
        returnUrl: `${PLATFORM_URL}/creators/access/complete?product=${product.id}`,
      }), `slipsurge-offer-product-v2-${product.id}`)
      if (!/^ch_[A-Za-z0-9]+$/.test(checkout.id) || !/^plan_[A-Za-z0-9]+$/.test(checkout.variant?.id??'')) throw new Error('Provider offer identity unavailable')
      if(checkout.variant?.product_id&&checkout.variant.product_id!==whopProductId)throw new Error('Provider product mismatch')
      const { error } = await admin.from('creator_products').update({
        whop_checkout_configuration_id: checkout.id, whop_plan_id: checkout.variant!.id, whop_product_id: whopProductId,
        purchase_url: `${PLATFORM_URL}/creators/offers/${product.id}`, updated_at: new Date().toISOString(),
      }).eq('id', product.id).eq('creator_id', userId)
      if (error) throw new Error('Provider offer could not be linked')
    }
    return NextResponse.json({ id: product.id, status: product.status, next: `/groups/create?offer=${product.id}` })
  } catch (cause) { return safeApiError('creator-offer', cause, 'Your draft is saved. Payment setup could not finish; retry to resume this offer.', 502) }
}

export async function PATCH(request: NextRequest) {
  const account = await creatorRouteAccount(request)
  if (account.error) return account.error
  const { userId } = account
  const body = await request.json().catch(() => null) as { productId?: string; status?: 'active' | 'paused' } | null
  if (!body?.productId || !UUID.test(body.productId) || !['active', 'paused'].includes(body.status || '')) return NextResponse.json({ error: 'Invalid offer update.' }, { status: 400 })
  const admin = createAdminClient()
  try {
    await setCreatorOfferStatus(admin, body.productId, body.status!, userId)
    return NextResponse.json({ ok: true, status: body.status })
  } catch (cause) {
    if (cause instanceof CreatorOfferError) return NextResponse.json({ error: cause.message }, { status: cause.status })
    return safeApiError('creator-offer-publish', cause, body.status === 'paused' ? 'SlipSurge checkout is paused. Whop could not confirm closure of existing links; retry Pause.' : 'The offer was not published. Try again.', 502)
  }
}
