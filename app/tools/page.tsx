import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import ServiceStatusBadge from '@/components/ServiceStatusBadge'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { TOOL_GROUPS, SOLUTION_GROUPS, LEARN_GROUPS } from '@/components/nav/energyNav'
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
          <div className="ke-tl-over">ENERGY TOOLS</div>
          <h1>Understand, plan and prepare.</h1>
          <p>Free, no sign-up. Each tool shows how it worked its answer out, and says so when something isn’t known yet.</p>
          <ServiceStatusBadge id="energy_tools" explain />
        </section>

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

        {[{ head: 'All energy tools', groups: TOOL_GROUPS }, { head: 'Solutions', groups: SOLUTION_GROUPS }, { head: 'Learn', groups: LEARN_GROUPS }].map((sec) => (
          <section key={sec.head} className="ke-tl-block" aria-label={sec.head}>
            <h2>{sec.head}</h2>
            {sec.groups.map((g) => (
              <div key={g.title} className="ke-tl-group">
                <h3>{g.title}</h3>
                <ul className="ke-tl-grid">
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="ke-tl-card">
                        <span className="ke-tl-icon" aria-hidden><l.Icon size={19} /></span>
                        <strong>{l.label}</strong>
                        <small>{l.blurb}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </main>
      <Footer />
    </div>
  )
}

const CSS = `
.ke-tl{padding:64px 0 80px}
.ke-tl-hero{max-width:1100px;margin:0 auto;padding:64px 20px 24px;display:grid;gap:14px}
.ke-tl-over{font-family:var(--font-mono);font-size:12px;letter-spacing:.3em;color:var(--ke-accent-text)}
.ke-tl-hero h1{font-family:var(--font-display);font-weight:800;font-size:clamp(34px,6vw,56px);line-height:1.04;letter-spacing:-.03em;color:var(--ke-ink-strong);margin:0}
.ke-tl-hero p{font-size:17px;line-height:1.6;color:rgb(var(--ke-text-rgb) / .72);margin:0;max-width:640px}
.ke-tl-block{max-width:1100px;margin:0 auto;padding:22px 20px}
.ke-tl-block h2{font-family:var(--font-display);font-size:24px;color:var(--ke-ink-strong);margin:0 0 14px}
.ke-tl-group h3{font-family:var(--font-mono);font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--ke-accent-text);margin:18px 0 10px;font-weight:600}
.ke-tl ul{list-style:none;margin:0;padding:0}
.ke-tl-needs{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.ke-tl-needs a{display:flex;align-items:center;gap:12px;min-height:56px;padding:12px 16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);color:var(--ke-ink-strong);text-decoration:none;font-weight:600}
.ke-tl-needs a svg:first-child{color:var(--ke-accent-text);flex:none}
.ke-tl-needs a span{flex:1}
.ke-tl-needs a:hover,.ke-tl-card:hover{border-color:var(--ke-green-400)}
.ke-tl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.ke-tl-card{display:grid;gap:4px;height:100%;padding:16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);text-decoration:none}
.ke-tl-card strong{color:var(--ke-ink-strong);font-size:15px}
.ke-tl-card small{color:rgb(var(--ke-text-rgb) / max(.64, var(--ke-text-min-a)));font-size:13px;line-height:1.4}
.ke-tl-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:rgba(163,214,50,.12);color:var(--ke-accent-text);margin-bottom:6px}
.ke-tl a:focus-visible{outline:2px solid var(--ke-green-400);outline-offset:2px}
`
