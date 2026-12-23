'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CONSENT_KEY as KEY, dispatchConsentChange } from '@/lib/consent'

/**
 * Compact, non-blocking cookie notice tucked into the bottom-left corner. Slides
 * up + fades in on load, dismisses smoothly. Frosted glass to match the site.
 * Records the choice for a year in localStorage + a `ke-cookie-consent` cookie.
 *
 * This is also the one place a visitor can grant or withdraw analytics
 * consent — see lib/consent.ts. "Essential only" has to mean analytics never
 * loads, not that it loads quietly anyway, so this dispatches the change
 * live rather than requiring a reload to take effect.
 */

export default function CookieConsent() {
  const [visible, setVisible] = useState(false)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let needed = true
    try {
      needed = !localStorage.getItem(KEY)
    } catch {
      needed = true
    }
    if (!needed) return
    setVisible(true)
    const t = setTimeout(() => setShown(true), 60) // trigger the slide-in
    return () => clearTimeout(t)
  }, [])

  const choose = (choice: 'accepted' | 'declined') => {
    try {
      localStorage.setItem(KEY, choice)
    } catch {
      // ignore
    }
    document.cookie = `${KEY}=${choice}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`
    dispatchConsentChange(choice === 'accepted' ? 'granted' : 'denied')
    setShown(false) // animate out
    setTimeout(() => setVisible(false), 340)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Cookie notice"
      style={{
        position: 'fixed',
        left: 'var(--ke-cb-gap, 20px)',
        bottom: 'calc(var(--ke-bb-h, 0px) + var(--ke-cb-gap, 20px))',
        zIndex: 70,
        // Leaves room for the assistant launcher on the right.
        width: 'min(360px, calc(100vw - var(--ke-cb-size, 60px) - 3 * var(--ke-cb-gap, 20px)))',
        // Solid, not frosted glass: over the dark pages the glass turned grey and the text failed contrast (audit §23.5a).
        background: 'var(--color-surface)',
        border: '1px solid rgba(16,24,20,.08)',
        borderRadius: 16,
        boxShadow: '0 16px 40px -12px rgba(16,24,20,.28)',
        padding: 16,
        opacity: shown ? 1 : 0,
        transform: shown ? 'translateY(0) scale(1)' : 'translateY(16px) scale(.98)',
        transition: 'opacity .35s cubic-bezier(.16,1,.3,1), transform .35s cubic-bezier(.16,1,.3,1)',
      }}
    >
      <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--color-text)', margin: '0 0 12px' }}>
        Cookies keep you signed in and remember your cart. May we also use them to see how the site is used?{' '}
        <Link href="/legal/privacy" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>Privacy</Link>.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={() => choose('accepted')}
          style={{ flex: 1, height: 44, borderRadius: 999, border: '1.5px solid var(--color-text)', background: 'transparent', color: 'var(--color-text)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
        >
          Accept
        </button>
        <button
          type="button"
          onClick={() => choose('declined')}
          style={{ flex: 1, height: 44, borderRadius: 999, border: '1.5px solid var(--color-text)', background: 'transparent', color: 'var(--color-text)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
        >
          Essential only
        </button>
      </div>
    </div>
  )
}
