import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import ServiceStatusBadge from '@/components/ServiceStatusBadge'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { TOOL_GROUPS } from '@/components/nav/energyNav'
import PickUp from './_components/PickUp'
import { NEEDS } from '@/lib/customerNeeds'

export const metadata = {
  title: 'Energy tools',
  description: 'Free tools for Jamaican homes and businesses: understand your JPS bill, size backup power and solar, compare EV costs, find chargers and prepare for storms.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Energy tools' }])

/** Every energy tool in one place (audit §4: tools were buried in the footer). */
export default function ToolsPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main className="ke-tl">
        <section className="ke-tl-hero">
          <h1>Free energy tools</h1>
          <p>No sign-up. Every answer shows how it was worked out.</p>
          <ServiceStatusBadge id="energy_tools" explain />
        </section>

        <PickUp />

        <section aria-labelledby="tl-needs" className="ke-tl-block">
          <h2 id="tl-needs">Start from what you need</h2>
          <ul className="ke-tl-needs">
            {NEEDS.map((n) => (
              <li key={n.label}>
                <Link href={n.href}>
                  <n.Icon size={20} aria-hidden />
                  <span>{n.label}</span>
                  <ArrowRight size={15} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="ke-tl-block" aria-labelledby="tl-all">
          <h2 id="tl-all">Every tool</h2>
          <ul className="ke-tl-grid">
            {TOOL_GROUPS.flatMap((g) => g.links).filter((l) => !NEEDS.some((n) => n.href === l.href)).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="ke-tl-card">
                  <span className="ke-tl-icon" aria-hidden><l.Icon size={19} /></span>
                  <strong>{l.label}</strong>
                  <small>{l.blurb}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Footer />
    </div>
  )
}

const CSS = `
.ke-tl{padding:64px 0 80px}
.ke-tl-hero{max-width:1100px;margin:0 auto;padding:64px 20px 24px;display:grid;gap:14px}
.ke-tl-hero h1{font-family:var(--font-display);font-weight:800;font-size:clamp(34px,6vw,56px);line-height:1.04;letter-spacing:-.03em;color:var(--ke-ink-strong);margin:0}
.ke-tl-hero p{font-size:17px;line-height:1.6;color:rgb(var(--ke-text-rgb) / .72);margin:0;max-width:640px}
.ke-tl-block{max-width:1100px;margin:0 auto;padding:22px 20px}
.ke-tl-block h2{font-family:var(--font-display);font-weight:700;letter-spacing:-.02em;font-size:28px;color:var(--ke-ink-strong);margin:0 0 14px}
.ke-tl ul{list-style:none;margin:0;padding:0}
.ke-tl-needs{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.ke-tl-needs a{display:flex;align-items:center;gap:12px;min-height:56px;padding:12px 16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);color:var(--ke-ink-strong);text-decoration:none;font-weight:600}
.ke-tl-needs a svg:first-child{color:var(--ke-accent-text);flex:none}
.ke-tl-needs a span{flex:1}
.ke-tl-needs a.is-todo{border-color:rgba(110,200,90,.5);background:rgba(63,157,42,.08)}
.ke-tl-needs a:hover,.ke-tl-card:hover{border-color:var(--ke-green-400)}
.ke-tl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.ke-tl-card{display:grid;gap:4px;height:100%;padding:16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);text-decoration:none}
.ke-tl-card strong{color:var(--ke-ink-strong);font-size:15px}
.ke-tl-card small{color:rgb(var(--ke-text-rgb) / max(.64, var(--ke-text-min-a)));font-size:13px;line-height:1.4}
.ke-tl-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:rgba(163,214,50,.12);color:var(--ke-accent-text);margin-bottom:6px}
.ke-tl a:focus-visible{outline:2px solid var(--ke-green-400);outline-offset:2px}
`
