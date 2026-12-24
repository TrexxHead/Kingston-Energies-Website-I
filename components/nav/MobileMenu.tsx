'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Gauge, Menu, MessageCircle, PackageSearch, ShoppingBag, X } from 'lucide-react'
import WhatsAppButton from '@/components/WhatsAppButton'
import { TOOL_GROUPS, SOLUTION_GROUPS, LEARN_GROUPS } from './energyNav'

const MAIN = [
  { href: '/shop', label: 'Shop', Icon: ShoppingBag },
  { href: '/my-energy', label: 'My Energy', Icon: Gauge },
  { href: '/track', label: 'Track an order', Icon: PackageSearch },
  { href: '/contact', label: 'Contact us', Icon: MessageCircle },
]
const SECTIONS = [
  { head: 'Energy Tools', groups: TOOL_GROUPS },
  { head: 'Solutions', groups: SOLUTION_GROUPS },
  { head: 'Learn', groups: LEARN_GROUPS },
]

/** The menu below 1180px, where the header links don't fit: main pages, then each group folded shut. */
export default function MobileMenu({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    sheet.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.dataset.menu = 'open' // hides the assistant while the menu is up
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      btn.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      delete document.documentElement.dataset.menu
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="ke-mm">
      <style>{CSS}</style>
      <button ref={btn} type="button" className="ke-mm__btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </button>
      {/* In <body>, not the header: the header's blur makes it the frame for fixed children, which cut the menu to the header's height. */}
      {open && createPortal(
        <div className="ke-mm">
        <div ref={sheet} tabIndex={-1} className="ke-mm__sheet" role="dialog" aria-label="Menu">
          <ul className="ke-mm__main">
            {MAIN.map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => setOpen(false)}><l.Icon size={19} aria-hidden /> {l.label}</Link>
              </li>
            ))}
          </ul>
          {SECTIONS.map((sec) => (
            <details key={sec.head} className="ke-mm__sec">
              <summary>{sec.head} <ChevronDown size={18} aria-hidden /></summary>
              <ul className="ke-mm__group">
                {sec.groups.flatMap((g) => g.links).filter((l) => !MAIN.some((m) => m.href === l.href)).map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} aria-current={pathname === l.href ? 'page' : undefined} onClick={() => setOpen(false)}>
                      <l.Icon size={17} aria-hidden /> {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          <div className="ke-mm__foot">
            <Link href={signedIn ? '/hub' : '/login'} onClick={() => setOpen(false)}>{signedIn ? 'My account' : 'Sign in'}</Link>
            <WhatsAppButton style={{ height: 48 }} />
            <a href="tel:+18763389958">Call 876-338-9958</a>
          </div>
        </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

const CSS = `
.ke-mm{display:none}
.ke-nav-links{display:flex;gap:22px;margin-left:8px;white-space:nowrap;align-items:center}
.ke-nav-link{display:inline-flex;align-items:center;min-height:40px;font-size:14px;color:rgb(var(--ke-text-rgb) / .78)}
.ke-nav-link:hover,.ke-nav-link.is-active{color:var(--ke-ink-strong)}
.ke-nav-link.is-active{box-shadow:inset 0 -2px var(--ke-green-500)}
@media (max-width:1179px){.ke-nav-links{display:none}.ke-mm{display:block}}
@media (max-width:767px){.ke-nav-inner{position:relative;gap:12px!important;padding:0 16px!important}.ke-nav-cart,.ke-nav-signin{display:none!important}}
/* Phones: the name stacks beside the sun, so search, profile and menu all have room. */
@media (max-width:440px){.ke-nav-word{font-size:12.5px!important;line-height:1.25;letter-spacing:.16em!important}.ke-nav-word span{display:block}.ke-nav-actions{gap:8px!important}}
@media (max-width:340px){.ke-nav-word{display:none}}
.ke-mm__btn{display:grid;place-items:center;width:40px;height:40px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .16);background:transparent;color:var(--ke-ink-strong);cursor:pointer}
.ke-mm__sheet{position:fixed;left:0;right:0;top:calc(var(--ke-ann-h, 0px) + 64px);bottom:0;z-index:60;overflow-y:auto;overscroll-behavior:contain;outline:none;padding:14px 20px calc(96px + env(safe-area-inset-bottom));background:rgb(var(--ke-bg-rgb));border-top:1px solid rgb(var(--ke-fg-rgb) / .08);animation:ke-mm-in .16s ease-out}
@keyframes ke-mm-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1}}
.ke-mm ul{list-style:none;margin:0;padding:0}
.ke-mm__main{display:grid;gap:2px;padding-bottom:12px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-mm .ke-mm__main a,.ke-mm .ke-mm__main a:visited{color:var(--ke-ink-strong)}
.ke-mm__main a{display:flex;align-items:center;gap:12px;min-height:50px;font-family:var(--font-display);font-weight:600;font-size:18px;text-decoration:none}
.ke-mm__main svg,.ke-mm__group svg{color:var(--ke-accent-text);flex:none}
.ke-mm__sec{border-bottom:1px solid rgb(var(--ke-fg-rgb) / .08)}
.ke-mm__sec summary{display:flex;align-items:center;justify-content:space-between;min-height:54px;font-family:var(--font-display);font-weight:600;font-size:18px;color:var(--ke-ink-strong);cursor:pointer;list-style:none}
.ke-mm__sec summary::-webkit-details-marker{display:none}
.ke-mm__sec summary svg{transition:transform .25s}
.ke-mm__sec[open] summary svg{transform:rotate(180deg)}
.ke-mm .ke-mm__group{padding-bottom:12px}
.ke-mm .ke-mm__group a{display:flex;gap:12px;align-items:center;min-height:46px;color:rgb(var(--ke-text-rgb) / .86);font-size:16px;text-decoration:none}
.ke-mm .ke-mm__group a[aria-current=page]{color:var(--ke-ink-strong);font-weight:600}
.ke-mm__foot{display:grid;gap:10px;padding-top:20px}
.ke-mm .ke-mm__foot>a{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:999px;font-weight:600;font-size:16px}
.ke-mm .ke-mm__foot>a:not([style]){border:1px solid rgb(var(--ke-fg-rgb) / .22);color:var(--ke-ink-strong)}
`
