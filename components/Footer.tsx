'use client'

import { useEffect, useRef, useState } from 'react'
import ThemePicker from '@/components/theme/ThemePicker'
import Link from 'next/link'
import Image from 'next/image'
import WhatsAppButton from './WhatsAppButton'
import { ENERGY_GROUPS } from './nav/energyNav'
import { ChevronDown, Mail, Phone } from 'lucide-react'
import { OPEN_COOKIE_CHOICES } from '@/lib/consent'
import { analytics } from '@/lib/analytics'

function InstagramGlyph({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}

const SHOP_COLUMN = [
  { href: '/shop?category=powerbanks', label: 'Power banks' },
  { href: '/shop?category=chargers,components', label: 'Chargers & cables' },
  { href: '/shop?category=accessories', label: 'Accessories' },
  { href: '/shop?category=stations', label: 'Stations' },
  { href: '/bulk-corporate', label: 'Bulk & corporate' },
]

// The energy tools, from the same grouped list as the navbar menu.
const FOOTER_TOOLS = ['/bill-explainer', '/solar/design', '/storm-ready', '/energy-map', '/garage']
const ENERGY_COLUMN = [
  ...FOOTER_TOOLS.flatMap((href) => ENERGY_GROUPS.flatMap((g) => g.links).filter((l) => l.href === href).slice(0, 1).map((l) => ({ href, label: l.label }))),
  { href: '/tools', label: 'All energy tools' },
]

const HELP_COLUMN = [
  { href: '/about', label: 'About' },
  { href: '/track', label: 'Track an order' },
  { href: '/contact', label: 'Contact us' },
  { href: '/faq', label: 'FAQ' },
  { href: '/services', label: 'Services' },
]

const LEGAL_COLUMN = [
  { href: '/legal/privacy', label: 'Privacy' },
  { href: '/legal/terms', label: 'Terms' },
  { href: '/legal/returns', label: 'Returns & Refunds' },
  { href: '/legal/warranty', label: 'Warranty' },
  { href: '/legal/delivery', label: 'Delivery & Rates' },
]

/** A plain column on wide screens; folded shut on phones, where five open columns run to two screens. */
function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const wide = window.matchMedia('(min-width:768px)')
    const sync = () => ref.current && (ref.current.open = wide.matches)
    sync()
    wide.addEventListener('change', sync)
    return () => wide.removeEventListener('change', sync)
  }, [])
  return (
    <details ref={ref} open className="ke-foot-col">
      <summary onClick={(e) => window.matchMedia('(min-width:768px)').matches && e.preventDefault()}>{title} <ChevronDown size={17} aria-hidden /></summary>
      <ul>
        {links.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}
      </ul>
    </details>
  )
}

function NewsletterBox() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (status === 'busy') return
    setStatus('busy')
    try {
      const res = await fetch('/api/marketing/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) throw new Error()
      setStatus('done')
      setEmail('')
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <div style={{ fontSize: 13, color: 'var(--ke-accent-text)', marginTop: 4 }}>
        You&apos;re on the list — thanks for signing up.
      </div>
    )
  }

  return (
    <form onSubmit={submit} style={{ marginTop: 4 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12.5, color: 'var(--ke-ink-strong)', marginBottom: 8 }}>
        Restocks and offers by email
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (status === 'error') setStatus('idle') }}
          placeholder="Email"
          aria-label="Email for updates"
          style={{
            flex: 1,
            minWidth: 0,
            height: 38,
            padding: '0 12px',
            borderRadius: 9,
            border: '1px solid rgb(var(--ke-fg-rgb) / .12)',
            background: 'rgb(var(--ke-fg-rgb) / .05)',
            color: 'var(--ke-ink-strong)',
            fontSize: 13,
          }}
        />
        <button
          type="submit"
          disabled={status === 'busy'}
          style={{
            height: 38,
            padding: '0 16px',
            borderRadius: 9,
            border: 'none',
            background: '#fff',
            color: '#0d1714',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: 12.5,
            cursor: 'pointer',
            opacity: status === 'busy' ? 0.6 : 1,
            flexShrink: 0,
          }}
        >
          {status === 'busy' ? '…' : 'Subscribe'}
        </button>
      </div>
      {status === 'error' && (
        <div style={{ fontSize: 11.5, color: 'var(--ke-danger-text)', marginTop: 6 }}>Couldn&apos;t sign you up — check the address and try again.</div>
      )}
    </form>
  )
}

export default function Footer({ showCta = true }: { showCta?: boolean }) {
  return (
    <footer style={{ background: 'var(--ke-dark-deep)', position: 'relative', overflow: 'hidden' }}>
      <style>{CSS}</style>
      {showCta && (
        <div className="ke-foot-cta">
          <h2>Not sure what you need?</h2>
          <p>Tell us what you want to keep on. A real person in Kingston will answer.</p>
          <Link href="/contact">Talk to us</Link>
        </div>
      )}

      {/* Columns */}
      <div className="ke-footer-grid ke-foot-cols">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Image src="/images/logo-sun.png" alt="" width={30} height={30} style={{ objectFit: 'contain' }} />
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15, color: 'var(--ke-ink-strong)' }}>
              KINGSTON <span style={{ color: 'var(--ke-accent-text)' }}>ENERGIES</span>
            </span>
          </div>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'rgb(var(--ke-text-rgb) / max(.5, var(--ke-text-min-a)))', margin: '14px 0 18px', maxWidth: 280 }}>
            Power banks, chargers, backup and solar for homes and businesses across Jamaica.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 22 }}>
            <a href="tel:+18763389958" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'rgb(var(--ke-text-rgb) / max(.55, var(--ke-text-min-a)))' }}>
              <Phone size={13} />
              876-338-9958
            </a>
            <a href="mailto:kingstonenergygroup@outlook.com" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'rgb(var(--ke-text-rgb) / max(.55, var(--ke-text-min-a)))' }}>
              <Mail size={13} />
              kingstonenergygroup@outlook.com
            </a>
            <WhatsAppButton style={{ height: 32, fontSize: 12.5, padding: '0 12px', alignSelf: 'flex-start' }} />
            <a
              href="https://instagram.com/kingstonenergies"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kingston Energies on Instagram"
              onClick={() => analytics.trackSocialInteraction('instagram', 'click', 'footer')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'rgb(var(--ke-text-rgb) / max(.55, var(--ke-text-min-a)))' }}
            >
              <InstagramGlyph size={13} />
              @kingstonenergies
            </a>
          </div>

          <NewsletterBox />
        </div>

        <FooterColumn title="Shop" links={SHOP_COLUMN} />
        <FooterColumn title="Energy tools" links={ENERGY_COLUMN} />
        <FooterColumn title="Help" links={HELP_COLUMN} />
        <FooterColumn title="Legal" links={LEGAL_COLUMN} />
      </div>

      <div style={{ borderTop: '1px solid rgb(var(--ke-fg-rgb) / .06)' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '16px var(--ke-gutter)', display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
          <ThemePicker compact />
          <span style={{ fontSize: 13, color: 'rgb(var(--ke-text-rgb) / max(.62, var(--ke-text-min-a)))' }}>
            <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_CHOICES))} style={{ minHeight: 32, padding: 0, marginRight: 16, border: 0, background: 'none', color: 'inherit', font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>
              Cookie choices
            </button>
            {/* The page may have been built last year: keep what was sent rather than failing hydration. */}
            <span suppressHydrationWarning>© {new Date().getFullYear()} Kingston Energies</span>
          </span>
        </div>
      </div>
    </footer>
  )
}

const CSS = `
.ke-foot-cta{max-width:1240px;margin:0 auto;padding:clamp(48px,6vw,80px) var(--ke-gutter);display:flex;flex-wrap:wrap;align-items:center;gap:8px 32px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .1)}
.ke-foot-cta h2{font-family:var(--font-display);font-weight:800;font-size:clamp(28px,3.6vw,44px);letter-spacing:-.03em;line-height:1.05;margin:0;color:var(--ke-ink-strong)}
.ke-foot-cta p{flex:1 1 280px;margin:0;font-size:17px;line-height:1.5;max-width:32em;color:rgb(var(--ke-text-rgb) / .8)}
.ke-foot-cta a{display:inline-flex;align-items:center;min-height:52px;padding:0 28px;border-radius:999px;background:var(--color-primary);color:var(--color-primary-contrast);font-family:var(--font-display);font-weight:700;font-size:16px}
.ke-foot-cols{max-width:1240px;margin:0 auto;padding:56px var(--ke-gutter) 40px;display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr 1fr;gap:40px}
.ke-foot-col summary{display:flex;justify-content:space-between;align-items:center;font-family:var(--font-display);font-weight:700;font-size:15px;color:var(--ke-ink-strong);list-style:none;margin-bottom:10px}
.ke-foot-col summary::-webkit-details-marker{display:none}
.ke-foot-col summary svg{display:none;transition:transform .25s}
.ke-foot-col ul{list-style:none;margin:0;padding:0}
.ke-foot-col li a{display:inline-flex;align-items:center;min-height:32px;font-size:14.5px;color:rgb(var(--ke-text-rgb) / .74)}
.ke-foot-col li a:hover{color:var(--ke-ink-strong)}
@media (max-width:1000px){.ke-foot-cols{grid-template-columns:repeat(4,1fr)!important}.ke-foot-cols>:first-child{grid-column:1/-1}}
@media (max-width:767px){
  .ke-foot-cta{padding:44px 20px;gap:12px}
  .ke-foot-cols{grid-template-columns:minmax(0,1fr)!important;gap:0!important;padding:32px 20px 20px!important}
  .ke-foot-cols>:first-child{margin-bottom:22px}
  .ke-foot-col{border-top:1px solid rgb(var(--ke-fg-rgb) / .1)}
  .ke-foot-col summary{min-height:52px;margin:0;font-size:16px;cursor:pointer}
  .ke-foot-col summary svg{display:block}
  .ke-foot-col[open] summary svg{transform:rotate(180deg)}
  .ke-foot-col ul{padding-bottom:14px}
  .ke-foot-col li a{min-height:44px;font-size:16px}
}
`
