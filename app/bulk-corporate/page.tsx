import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import PageHead from '@/components/PageHead'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { getShopProducts } from '@/lib/products'
import { getProduct } from '@/lib/catalog'
import BulkPicker from './_components/BulkPicker'

export const metadata = {
  title: 'Bulk & corporate orders',
  description: 'Choose power banks, chargers and accessories by quantity and ask for a bulk price, delivered anywhere in Jamaica.',
}
export const revalidate = 300

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Bulk & corporate' }])

const ANSWERS: [string, string][] = [
  ['How is the price set?', 'By quantity, per product. We confirm it in writing before you pay.'],
  ['What paperwork do I get?', 'One itemised invoice for the whole order.'],
  ['Where do you deliver?', 'Every parish. Tell us the date you need it and we plan around it.'],
]

export default async function BulkCorporatePage() {
  const products = await getShopProducts()
  // The quote form and its inbox work from the same product ids as the catalogue.
  const items = products.filter((p) => p.inStock && getProduct(p.id)).map((p) => ({ id: p.id, name: p.name, price: p.price, img: p.image ?? null }))
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main>
        <PageHead title="Order for a team, an event or a store" img="/images/pay-transaction.jpg" alt="A customer paying at the Kingston Energies table">
          <p>Say how many of each. We come back with one price for everything.</p>
        </PageHead>
        <div className="ke-bc">
          {items.length > 0 ? <BulkPicker items={items} /> : <p><Link href="/contact/quote?for=bulk">Tell us what you need</Link> and we’ll send a price.</p>}
          <dl>
            {ANSWERS.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}
          </dl>
        </div>
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-bc{max-width:1160px;margin:0 auto;padding:0 var(--ke-gutter) clamp(56px,8vw,100px)}
.ke-bc dl{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin:clamp(44px,6vw,72px) 0 0}
.ke-bc dt{font-family:var(--font-display);font-weight:700;font-size:18px;color:var(--ke-ink-strong)}
.ke-bc dd{margin:6px 0 0;font-size:15.5px;line-height:1.5}
@media (max-width:760px){.ke-bc dl{grid-template-columns:1fr;gap:18px}}
`
