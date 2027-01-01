import Image from 'next/image'
import Link from 'next/link'
import { SERVICES as STATUS, type ServiceId } from '@/lib/serviceStatus'
import Navbar from '@/components/Navbar'
import ClosingBanner from '@/components/ClosingBanner'
import PageHead from '@/components/PageHead'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'About us',
  description: 'Who we are, how we started at Kingston markets, and what is open today.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'About' }])

const PROMISES: [string, string][] = [
  ['Faulty on arrival?', 'Tell us within 14 days and we replace or refund it. After that the maker’s warranty applies.'],
  ['Any parish', 'Our own courier in Kingston, St. Andrew and St. Catherine, Knutsford Express everywhere else, or collect in Kingston for free.'],
  ['Straight answers', 'If nothing we sell will run your fridge, we say so. If we don’t know a figure, we say that too.'],
]

const ids = Object.keys(STATUS) as ServiceId[]
const GROUPS: [string, ServiceId[]][] = [
  ['Buy or book today', ids.filter((i) => ['available', 'pilot'].includes(STATUS[i].status))],
  ['Free to use online', ids.filter((i) => STATUS[i].status === 'free_tool')],
  ['Not open yet', ids.filter((i) => ['coming_soon', 'in_development'].includes(STATUS[i].status))],
]

export default function About() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main>
        <PageHead title="A Kingston shop for power you can count on" img="/images/cable-handover.jpg" alt="Handing a cable to a customer across the Kingston Energies table">
          <p>Power banks, chargers and backup from makers like Anker, UGREEN and Charmast, with a real person in Kingston behind every sale.</p>
        </PageHead>
        <div className="ke-ab">
          <section className="ke-ab-story" aria-labelledby="ab-story">
            <figure><Image src="/images/brand-card.jpg" alt="A hand holding a Kingston Energies card" fill sizes="(max-width:820px) 100vw, 560px" /></figure>
            <div>
              <h2 id="ab-story">Born at the market</h2>
              <p>We started hand to hand at markets and pop-ups, keeping people charged when it mattered. You could ask us anything and get an answer on the spot. Call or WhatsApp today and it is still us who pick up.</p>
              <p>The energy tools came from the same place. People kept asking what a battery would run and whether solar was worth it, so we built free ones and showed the sums.</p>
            </div>
          </section>
          <section aria-labelledby="ab-expect">
            <h2 id="ab-expect">What you can expect</h2>
            <dl>{PROMISES.map(([t, b]) => <div key={t}><dt>{t}</dt><dd>{b}</dd></div>)}</dl>
          </section>
          {/* Same source as every other page (lib/serviceStatus.ts). */}
          <section id="roadmap" aria-labelledby="ab-status">
            <h2 id="ab-status">Where things stand</h2>
            <div className="ke-ab-status">
              {GROUPS.filter(([, g]) => g.length).map(([t, g]) => (
                <div key={t}><h3>{t}</h3><ul>{g.map((i) => <li key={i}>{STATUS[i].name}</li>)}</ul></div>
              ))}
            </div>
            <p>Want to hear when installation opens? <Link href="/contact?for=solar">Leave your details</Link>.</p>
          </section>
        </div>
        <ClosingBanner title="Need a hand choosing?" primary={{ href: '/shop', label: 'Go to the shop' }} secondary={{ href: '/contact', label: 'Get in touch' }} />
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-ab{max-width:1160px;margin:0 auto;padding:clamp(20px,4vw,48px) var(--ke-gutter) clamp(56px,8vw,100px);display:grid;gap:clamp(48px,8vw,96px)}
.ke-ab section{scroll-margin-top:90px}
.ke-ab h2{margin:0 0 20px;font-family:var(--font-display);font-weight:800;font-size:clamp(26px,4vw,42px);letter-spacing:-.03em;color:var(--ke-ink-strong)}
.ke-ab p{margin:0 0 14px;font-size:17px;line-height:1.6;max-width:36em}
.ke-ab-story{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,5vw,72px);align-items:center}
.ke-ab-story figure{position:relative;margin:0;aspect-ratio:3/2;border-radius:24px;overflow:hidden;background:rgb(var(--ke-fg-rgb) / .06)}
.ke-ab-story img{object-fit:cover}
.ke-ab dl{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin:0}
.ke-ab dt{font-family:var(--font-display);font-weight:700;font-size:20px;color:var(--ke-ink-strong)}
.ke-ab dd{margin:6px 0 0;font-size:16px;line-height:1.5}
.ke-ab-status{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-bottom:20px}
.ke-ab-status h3{margin:0;padding-bottom:10px;border-bottom:2px solid var(--ke-green-400);font-family:var(--font-display);font-weight:700;font-size:17px;color:var(--ke-ink-strong)}
.ke-ab-status ul{list-style:none;margin:0;padding:0}
.ke-ab-status li{padding:11px 0;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .12);font-size:15.5px}
.ke-root .ke-ab p a{color:var(--ke-accent-text);text-decoration:underline;text-underline-offset:3px}
@media (max-width:820px){.ke-ab-story,.ke-ab dl,.ke-ab-status{grid-template-columns:1fr}}
`
