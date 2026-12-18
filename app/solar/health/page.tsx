import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import HealthCheck from './_components/HealthCheck'

export const metadata = {
  title: 'Is my solar system performing?',
  description: 'Check your solar system’s health from its daily production — import the app’s CSV or a screenshot, compare 7, 30 and 90 days with typical sunshine for your parish, and see what to check first.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Going solar in Jamaica', path: '/guides/going-solar' }, { name: 'System health check' }])

export default function SolarHealthPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 900, margin: '0 auto', padding: '64px 20px 24px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--ke-accent-text)' }}>SYSTEM HEALTH CHECK</div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(32px,6vw,56px)', lineHeight: 1.04, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '16px 0 0' }}>Is my system performing?</h1>
          <p style={{ fontSize: 17, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '18px 0 0', maxWidth: 680 }}>
            Your inverter app shows how much your panels made each day. Bring in a week or more and we compare it with what a system like yours typically makes in your parish at this time of year — allowing for outages, a full battery and panel age.
          </p>
        </section>
        <section style={{ maxWidth: 900, margin: '0 auto', padding: '0 20px 80px' }}>
          <HealthCheck />
        </section>
      </main>
      <Footer />
    </div>
  )
}
