import Link from 'next/link'
import OutageCostCalculator from './_components/OutageCostCalculator'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import PageHead from '@/components/PageHead'
import ClosingBanner from '@/components/ClosingBanner'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'Business power continuity',
  description: 'What does an outage actually cost your business? Estimate it, then build a backup power plan around real numbers.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Business power continuity' }])

const NEXT = [
  { href: '/storm-ready#backup-runtime', title: 'Check the backup you have', body: 'How long it runs your tills, lights and fridge.' },
  { href: '/business-tools', title: 'Compare generator and battery', body: 'Fuel, size and yearly cost.' },
  { href: '/solar/design', title: 'Size solar with a battery', body: 'For long or frequent outages, and the bill.' },
]

export default function BusinessPowerContinuityPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main>
        <PageHead title="What does an outage cost you?"><p>Put in your own sales. No sign-in, and nothing is saved.</p></PageHead>
        <OutageCostCalculator />
        <section className="ke-bn" aria-labelledby="bn-h">
          <h2 id="bn-h">Then decide what to back up</h2>
          <ul>{NEXT.map((n) => <li key={n.href}><Link href={n.href}>{n.title}</Link><p>{n.body}</p></li>)}</ul>
        </section>
        <ClosingBanner title="Want us to look at it with you?" primary={{ href: '/contact?for=business', label: 'Talk to us' }} secondary={{ href: '/hub/energy-checkup', label: 'Full checkup (sign in)' }} />
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-bn{max-width:1160px;margin:0 auto;padding:clamp(32px,5vw,64px) var(--ke-gutter) clamp(56px,8vw,100px)}
.ke-bn h2{margin:0 0 20px;font-family:var(--font-display);font-weight:800;font-size:clamp(24px,3.4vw,34px);letter-spacing:-.025em;color:var(--ke-ink-strong)}
.ke-bn ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:28px}
.ke-root .ke-bn a{font-family:var(--font-display);font-weight:700;font-size:19px;color:var(--ke-ink-strong);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px}
.ke-bn p{margin:8px 0 0;font-size:15.5px;line-height:1.5}
@media (max-width:760px){.ke-bn ul{grid-template-columns:1fr;gap:20px}}
`
