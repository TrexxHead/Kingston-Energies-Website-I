'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Cookie } from 'lucide-react'
import { CONSENT_KEY as KEY, dispatchConsentChange, getStoredConsent, OPEN_COOKIE_CHOICES, type Consent } from '@/lib/consent'

/**
 * A small cookie button in the bottom-left corner; tapping it opens the choice.
 *   not chosen yet — the button, with a dot and a label that folds away
 *   essential only — the plain button stays, so the choice can be changed
 *   accepted       — nothing. "Cookie choices" in the footer opens it again.
 * Analytics stays off until "Accept" is pressed (lib/consent.ts), so leaving the
 * button alone is the same as saying no. The choice is kept in localStorage and
 * for a year in a cookie. Not shown in the account and admin areas, where the
 * corner holds their own menu.
 */
export default function CookieConsent() {
  const [consent, setConsent] = useState<Consent | null>(null) // null until read, so the server renders nothing
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const box = useRef<HTMLDivElement>(null)
  const icon = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setConsent(getStoredConsent())
    const show = () => setOpen(true)
    window.addEventListener(OPEN_COOKIE_CHOICES, show)
    return () => window.removeEventListener(OPEN_COOKIE_CHOICES, show)
  }, [])

  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      icon.current?.focus()
    }
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  const choose = (next: 'granted' | 'denied') => {
    const value = next === 'granted' ? 'accepted' : 'declined'
    try {
      localStorage.setItem(KEY, value)
    } catch {
      // private browsing: the choice lasts for this page
    }
    document.cookie = `${KEY}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`
    dispatchConsentChange(next)
    setConsent(next)
    setOpen(false)
    if (next === 'denied') icon.current?.focus()
  }

  if (consent === null || /^\/(hub|admin)(\/|$)/.test(pathname)) return null
  const showIcon = consent !== 'granted'
  if (!showIcon && !open) return null

  return (
    <div ref={box} className="ke-ck">
      <style>{CSS}</style>
      {open && (
        <div ref={panel} id="ke-ck-panel" className="ke-ck-panel" role="dialog" aria-label="Cookie choices" tabIndex={-1}>
          <p>
            Cookies keep you signed in and remember your cart. May we also use them to see how the site is used?{' '}
            <Link href="/legal/privacy">Privacy</Link>.
          </p>
          <div>
            <button type="button" onClick={() => choose('granted')}>Accept</button>
            <button type="button" onClick={() => choose('denied')}>Essential only</button>
          </div>
        </div>
      )}
      {showIcon && (
        <button ref={icon} type="button" className="ke-ck-icon" aria-label="Cookie choices" aria-expanded={open} aria-controls={open ? 'ke-ck-panel' : undefined} data-new={consent === 'unknown' || undefined} onClick={() => setOpen((o) => !o)}>
          <Cookie size={20} aria-hidden />
          {consent === 'unknown' && <span aria-hidden>Cookie choices</span>}
        </button>
      )}
    </div>
  )
}

const CSS = `
.ke-ck{position:fixed;z-index:64;left:var(--ke-cb-side,20px);bottom:calc(var(--ke-bb-h,0px) + var(--ke-cb-gap,20px));display:grid;justify-items:start;gap:10px;pointer-events:none;transition:bottom .3s cubic-bezier(.2,.8,.2,1)}
.ke-ck>*{pointer-events:auto}
html[data-menu=open] .ke-ck{display:none}
.ke-root .ke-ck-icon{position:relative;display:flex;align-items:center;height:44px;min-width:44px;padding:0 11px;border-radius:999px;border:1px solid var(--color-border-strong);background:var(--color-surface);color:var(--color-text);box-shadow:0 8px 24px -10px rgba(8,22,16,.42);font-size:13.5px;font-weight:600;cursor:pointer}
.ke-ck-icon span{overflow:hidden;white-space:nowrap;max-width:0;animation:ke-ck-label 6.5s ease 1s 1 both}
@keyframes ke-ck-label{0%,100%{max-width:0;padding-left:0;opacity:0}8%,92%{max-width:130px;padding-left:8px;opacity:1}}
.ke-ck-icon[data-new]::after{content:'';position:absolute;top:0;right:0;width:11px;height:11px;border-radius:50%;background:var(--color-primary);border:2px solid var(--color-surface)}
.ke-ck-panel{width:min(340px,calc(100vw - 2 * var(--ke-cb-side,20px)));padding:16px;border-radius:16px;border:1px solid var(--color-border);background:var(--color-surface);box-shadow:0 16px 40px -12px rgba(8,22,16,.42);outline:none;transform-origin:22px 100%;animation:ke-ck-in .22s cubic-bezier(.2,.8,.2,1)}
@keyframes ke-ck-in{from{opacity:0;transform:scale(.92)}}
.ke-ck-panel p{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--color-text)}
.ke-root .ke-ck-panel a{color:var(--color-primary-strong);text-decoration:underline}
.ke-ck-panel div{display:flex;gap:8px}
.ke-root .ke-ck-panel button{flex:1;height:44px;border-radius:999px;border:1.5px solid var(--color-text);background:transparent;color:var(--color-text);font-family:var(--font-display);font-weight:600;font-size:14px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.ke-ck,.ke-ck-panel{transition:none;animation:none}.ke-ck-icon span{animation:none;display:none}}
`
