import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import BillTools from './_components/BillTools'

export const metadata = {
  title: 'JPS Bill Explainer — why did my light bill go up?',
  description: 'Add one JPS bill or many, as photos or PDFs. See your daily use, what each kWh really costs, and exactly why your bill changed.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Bill Explainer' }])

export default function BillExplainerPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 960, margin: '0 auto', padding: '48px 20px 24px' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,56px)', lineHeight: 1.04, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '16px 0 0' }}>
            Why is my light bill this much?
          </h1>
          <p style={{ fontSize: 17, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '18px 0 0', maxWidth: 680 }}>
            Add one JPS bill or a whole year of them. See your daily use, what each kWh really costs, and how much of a change came from you, from the price, or from extra days.
          </p>
        </section>
        <section style={{ maxWidth: 960, margin: '0 auto', padding: '0 20px 80px' }}>
          <BillTools />
        </section>
      </main>
      <Footer />
    </div>
  )
}
