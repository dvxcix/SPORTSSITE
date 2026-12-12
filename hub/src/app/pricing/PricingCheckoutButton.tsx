'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { WhopElements, Checkout, CheckoutElement } from '@whop/elements-react'
import { loadWhop } from '@whop/elements'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { trackProductEvent } from '@/lib/productAnalytics'
import { previewPricingPath, type PreviewContext } from '@/lib/publicResearchPreview'
import { isTrustedWhopUrl } from '@/lib/whopUrl'
import { useTheme } from '@/components/theme/ThemeProvider'

// The server authors account-linking metadata in a checkout configuration.
// Elements creates its own session; fulfillment stays in the signed webhooks.
export function PricingCheckoutButton({ planId, label, loggedIn, highlight, preview }: { planId: string; label: string; loggedIn: boolean; highlight?: boolean; preview?: PreviewContext | null }) {
  const router = useRouter()
  const { theme } = useTheme()
  const returnPath = previewPricingPath(preview ?? null)
  const [checkoutConfigurationId, setCheckoutConfigurationId] = useState<string | null>(null)
  const [purchaseUrl, setPurchaseUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Decided in JS, not a CSS @media breakpoint — reported live twice now that
  // the modal still rendered as the centered/rounded desktop popup on a real
  // phone (rounded corners, a visible gap above showing the page behind it),
  // meaning the @media (max-width: 640px) override wasn't reliably taking
  // effect. matchMedia gives one unambiguous answer instead of trusting the
  // cascade to apply three separate !important overrides correctly.
  const [isMobile, setIsMobile] = useState(false)

  // Reported live: on mobile, the embedded checkout form can run taller than
  // the viewport, and the global Watchlist/My Picks FABs (mounted site-wide,
  // not just on Dugout — see RootLayoutShell) sat on top of it right where a
  // lower field needed to be reached. This body class hides them for as long
  // as the modal is actually open (see globals.css), not just while this
  // component happens to be mounted.
  useEffect(() => {
    if (!checkoutConfigurationId) return
    document.body.classList.add('ss-modal-open')
    const mq = window.matchMedia('(max-width: 640px)')
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => {
      document.body.classList.remove('ss-modal-open')
      mq.removeEventListener('change', update)
    }
  }, [checkoutConfigurationId])

  async function startCheckout() {
    trackProductEvent('pricing_checkout_clicked', { plan_id: planId, logged_in: loggedIn, preview_sport: preview?.sport ?? null })
    if (!loggedIn) {
      router.push('/auth/login?next=' + encodeURIComponent(returnPath))
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/whop/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, ...(preview && { preview: Object.fromEntries(new URLSearchParams(returnPath.split('?')[1])) }) }),
        signal: AbortSignal.timeout(25_000),
      })
      const data = await res.json()
      if (!res.ok || typeof data?.checkoutConfigurationId !== 'string' || !data.checkoutConfigurationId.startsWith('ch_') || !isTrustedWhopUrl(data.purchaseUrl)) throw new Error('checkout_session_failed')
      setPurchaseUrl(data.purchaseUrl)
      setCheckoutConfigurationId(data.checkoutConfigurationId)
      trackProductEvent('pricing_checkout_opened', { plan_id: planId, preview_sport: preview?.sport ?? null })
    } catch {
      setError('Checkout could not be opened. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        onClick={startCheckout}
        disabled={loading}
        size="lg"
        className="w-full"
        style={highlight ? { borderColor: 'var(--accent)' } : undefined}
      >
        {loading ? 'Loading…' : label}
      </Button>
      {error && <p style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{error}</p>}
      {checkoutConfigurationId && createPortal(
        // The overlay itself is the ONE scrollable element (not a flex-
        // centered overlay wrapping a separately-scrollable card) — on
        // mobile the card is just tall in-flow content the overlay scrolls
        // to reveal, the same shape as scrolling a normal page. A card with
        // its own nested overflow, inside a flex-centered parent, still
        // scrolled fine by every DOM measurement (scrollHeight > clientHeight,
        // overflow: auto) but real touch drags starting on the embedded
        // cross-origin Whop iframe weren't reliably reaching it on a real
        // phone — fewer nested scroll containers is the standard fix for
        // that class of bug.
        //
        // Portaled to document.body — reported live on desktop: every
        // pricing card is wrapped in CometCard, whose tilt effect sets a
        // real inline `transform` on the card div (present at rest too,
        // post-hover: mouseleave resets it to an identity `rotateX(0deg)…`
        // string, not removes it) plus `overflow: hidden`. A `transform`
        // on an ancestor — any value, including an identity one — makes
        // that ancestor the containing block for a `position: fixed`
        // descendant per spec, so this modal was rendering "fixed" to the
        // CARD, then getting clipped by the card's own overflow:hidden,
        // instead of covering the real viewport. Never showed up on mobile
        // since CometCard's tilt only ever fires on mousemove, which touch
        // interaction never triggers. Rendering outside the card's DOM
        // subtree entirely is the only fix that holds regardless of what
        // any ancestor's CSS does.
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Secure checkout"
          style={{
            position: 'fixed', inset: 0, background: 'var(--overlay)', zIndex: 1000,
            overflowX: 'hidden', overflowY: 'auto', WebkitOverflowScrolling: 'touch',
          }}
        >
          {/*
            Keep the card centered while it fits, but let this rail grow with
            the checkout once Whop reports a taller iframe. Centering the card
            directly inside the fixed-height scrolling overlay positioned the
            top of an oversized card above scrollTop=0 on desktop, making the
            first payment fields permanently unreachable.

            The rail itself never scrolls: the overlay above remains the one
            continuous scrolling surface on both desktop and mobile.
          */}
          <div style={{
            minHeight: '100%',
            width: '100%',
            display: 'flex',
            alignItems: isMobile ? 'stretch' : 'center',
            justifyContent: 'center',
            padding: isMobile ? 0 : 16,
            boxSizing: 'border-box',
          }}>
            <div style={{
              background: 'var(--surface)',
              borderRadius: isMobile ? 0 : 16,
              maxWidth: isMobile ? 'none' : 480,
              width: '100%',
              minHeight: isMobile ? '100dvh' : undefined,
              position: 'relative',
              flex: '0 0 auto',
              boxSizing: 'border-box',
              padding: 24,
              paddingTop: isMobile ? 'max(24px, env(safe-area-inset-top))' : 24,
              border: '1px solid var(--border)',
            }}>
              <Button variant="ghost" size="icon"
                type="button"
                onClick={() => setCheckoutConfigurationId(null)}
                aria-label="Close checkout"
                style={{ position: 'absolute', top: 8, right: 8, minWidth:44, minHeight:44, background: 'none', border: 'none', cursor: 'pointer', padding: 8, zIndex: 1 }}
              >
                <X size={20} color="var(--text-3)" />
              </Button>
              <WhopElements
                elements={loadWhop()}
                appearance={{ theme: { appearance: theme, accentColor: 'lime' } }}
                onLoadError={() => setError('Secure checkout could not load. Close it and try again.')}
              >
                <Checkout
                  key={checkoutConfigurationId}
                  checkoutConfiguration={checkoutConfigurationId}
                  returnUrl={window.location.origin + returnPath}
                  onComplete={result => {
                    if (result.result === 'payment') {
                      trackProductEvent('pricing_checkout_completed', { plan_id: planId, preview_sport: preview?.sport ?? null })
                    }
                  }}
                >
                  <CheckoutElement
                    onError={() => setError('Secure checkout could not load. Close it and try again.')}
                    fallback={<div role="status" style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>Loading checkout…</div>}
                  />
                </Checkout>
              </WhopElements>
              {error && <p role="alert" style={{ color: 'var(--red)', marginTop: 12 }}>{error}</p>}
              {purchaseUrl && <a href={purchaseUrl} style={{ display: 'inline-flex', minHeight:44, alignItems:'center', marginTop: 16, color: 'var(--text-2)', fontSize: 13 }}>Continue securely on Whop</a>}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
