import Link from 'next/link'
import Navbar from '@/components/Navbar'
import ClosingBanner from '@/components/ClosingBanner'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { getShopProducts } from '@/lib/products'
import { connectorsOf } from '@/lib/shop/compat'
import PowerPicker from './_components/PowerPicker'

export const metadata = {
  title: 'What will this power? A guide to picking the right backup',
  description: 'Tap an appliance and see whether a power bank, a power station or a home battery can run it.',
}
export const revalidate = 600

const breadcrumbs = buildBreadcrumbs([
  { name: 'Home', path: '/' },
  { name: 'Guides', path: '/guides' },
  { name: 'What will this power?' },
])

const LABEL: [string, string][] = [
  ['W', 'Watts. How hard it works right now. The battery’s watts must be higher.'],
  ['Wh', 'Watt-hours. How much a battery holds. 100 W for 3 hours uses 300 Wh, plus losses.'],
  ['V × A', 'No watts on the label? Multiply volts by amps.'],
  ['Surge', 'The short burst a motor needs to start. Only matters for fridges, pumps and air conditioners.'],
]

export default async function WhatWillThisPowerGuide() {
  const products = await getShopProducts()
  const wall = products.some((p) => p.cat === 'stations' && p.inStock && connectorsOf(p).includes('AC outlet'))
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main className="ke-wg">
        <header>
          <h1>What will this power?</h1>
          <p>Tap what you want to keep on.</p>
        </header>
        <PowerPicker wallOutletInStock={wall} />
        <section aria-labelledby="wg-label">
          <h2 id="wg-label">Four things to read on a label</h2>
          <dl>
            {LABEL.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p>For hours, not just yes or no, put your battery and appliances into <Link href="/storm-ready#backup-runtime">the runtime check</Link>.</p>
        </section>
      </main>
      <ClosingBanner title="Not sure where to start?" text="Answer a few questions and we’ll match you to what’s in stock, or say so if nothing fits." primary={{ href: '/find-my-power', label: 'Find my power' }} secondary={{ href: '/contact', label: 'Ask us' }} />
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-wg{max-width:1160px;margin:0 auto;padding:calc(64px + clamp(24px,6vw,72px)) var(--ke-gutter) clamp(48px,8vw,96px)}
.ke-wg h1{margin:0;font-family:var(--font-display);font-weight:800;font-size:clamp(36px,6vw,64px);letter-spacing:-.035em;line-height:1.02;color:var(--ke-ink-strong)}
.ke-wg header p{margin:12px 0 24px;font-size:18px}
.ke-wg section h2{font-family:var(--font-display)}
.ke-wg>section{margin-top:clamp(44px,7vw,80px)}
.ke-wg>section>h2{margin:0 0 20px;font-weight:800;font-size:clamp(24px,3.4vw,34px);letter-spacing:-.025em;color:var(--ke-ink-strong)}
.ke-wg dl{display:grid;grid-template-columns:repeat(4,1fr);gap:24px;margin:0 0 20px}
.ke-wg dt{font-family:var(--font-display);font-weight:800;font-size:26px;color:var(--ke-accent-text)}
.ke-wg dd{margin:6px 0 0;font-size:15px;line-height:1.5}
.ke-root .ke-wg>section>p a{color:var(--ke-accent-text);text-decoration:underline;text-underline-offset:3px}
@media (max-width:900px){.ke-wg dl{grid-template-columns:1fr 1fr}}
@media (max-width:520px){.ke-wg dl{grid-template-columns:1fr;gap:16px}.ke-wg dl>div{display:grid;grid-template-columns:86px 1fr;gap:12px}.ke-wg dt{font-size:20px}.ke-wg dd{margin:0}}
`
