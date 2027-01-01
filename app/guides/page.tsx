import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import PageHead from '@/components/PageHead'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'Guides',
  description: 'Plain guides to backup power and going solar in Jamaica.',
}

const GUIDES = [
  { href: '/guides/what-will-this-power', img: '/images/powerbanks-window.jpg', title: 'What will this power?', body: 'Tap an appliance, see what can run it.' },
  { href: '/guides/going-solar', img: '/images/energy/rooftop.webp', title: 'Going solar', body: 'From your JPS bill to switch-on, and the papers you should be given.' },
  { href: '/home-charging', img: '/images/energy/charging.webp', title: 'Charging a car at home', body: 'Wall socket or wall charger, and what it adds to the bill.' },
  { href: '/storm-ready', img: '/images/energy/storm.webp', title: 'Getting ready for a storm', body: 'How long your backup lasts, and what to do before the light goes.' },
]
const MORE = [
  { href: '/bill-explainer', label: 'Read my JPS bill' },
  { href: '/net-billing', label: 'Selling power to JPS' },
  { href: '/financing', label: 'Paying monthly for solar' },
  { href: '/faq', label: 'Delivery, payment, warranty and returns' },
]

export default function GuidesPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Guides' }])} />
      <style>{CSS}</style>
      <Navbar />
      <main>
        <PageHead title="Guides" />
        <div className="ke-gd">
          <ul>
            {GUIDES.map((g) => (
              <li key={g.href}><Link href={g.href}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.img} alt="" />
                <h2>{g.title}</h2>
                <p>{g.body}</p>
              </Link></li>
            ))}
          </ul>
          <nav aria-label="More answers">{MORE.map((m) => <Link key={m.href} href={m.href}>{m.label}</Link>)}</nav>
        </div>
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-gd{max-width:1160px;margin:0 auto;padding:0 var(--ke-gutter) clamp(56px,8vw,100px)}
.ke-gd ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:36px 28px}
.ke-root .ke-gd li a{display:block;color:inherit;text-decoration:none}
.ke-gd img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:20px}
.ke-gd h2{margin:14px 0 0;font-family:var(--font-display);font-weight:700;font-size:24px;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-gd li a:hover h2{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px}
.ke-gd p{margin:4px 0 0;font-size:16px;line-height:1.5}
.ke-gd nav{display:grid;margin-top:44px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .14)}
.ke-root .ke-gd nav a{display:flex;align-items:center;min-height:54px;border-top:1px solid rgb(var(--ke-fg-rgb) / .14);font-weight:600;font-size:16.5px;color:var(--ke-ink-strong);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
@media (max-width:640px){.ke-gd ul{grid-template-columns:1fr;gap:26px}}
`
