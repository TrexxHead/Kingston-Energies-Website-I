import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import { getStormPrepContent } from '@/lib/stormPrepContent'
import StormWatch from './_components/StormWatch'
import BackupRuntime from './_components/BackupRuntime'
import Shelters from './_components/Shelters'
import StormChecklist from './_components/StormChecklist'
import { STORM_READY_CSS, STORM_MODE_CSS } from './_components/styles'
import { SAFETY } from '@/lib/storm/guidance'
import StormModeShell from './_components/StormMode'
import StormPack from './_components/StormPack'
import StormReminder from './_components/StormReminder'

export const metadata = {
  title: 'Storm ready: hurricanes, shelters and backup power in Jamaica',
  description: 'Active Atlantic storms from the National Hurricane Center, emergency shelters, how long your battery backup will last, and a power checklist for hurricane season.',
}

// Checklist content is admin-editable; refresh it at most every 10 minutes.
export const revalidate = 600

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Storm ready' }])


export default async function StormReadyPage() {
  const content = await getStormPrepContent()
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{STORM_READY_CSS + STORM_MODE_CSS}</style>
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 1100, margin: '0 auto', padding: '72px 20px 28px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--ke-accent-text)' }}>STORM READY</div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,56px)', lineHeight: 1.04, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '16px 0 0' }}>
            Ready before the lights go out
          </h1>
          <p style={{ fontSize: 17, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '18px 0 0', maxWidth: 680 }}>
            What’s out in the Atlantic, where the shelters are, how long your backup power will last, and what to charge before the storm. For watches and warnings, always follow the Meteorological Service and ODPEM.
          </p>
        </section>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 20px 80px' }}>
          <StormModeShell>
          <div style={{ display: 'grid', gap: 20, marginTop: 20 }}>
          <StormWatch />
          <BackupRuntime />
          <div className="ke-sr-two">
            <StormChecklist items={content.checklist} />
            <section className="ke-sr-safety" aria-labelledby="sf-title">
              <h2 id="sf-title" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 20, color: 'var(--ke-ink-strong)', margin: 0 }}>
                Electrical safety
              </h2>
              {SAFETY.map((g) => (
                <div key={g.h}>
                  <h3 className="ke-sr-h3">{g.h}</h3>
                  <ul>
                    {g.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          </div>
          <Shelters />
          <StormPack items={content.checklist} />
          <StormReminder />
          </div>
          </StormModeShell>
        </div>
      </main>
      <Footer />
    </div>
  )
}
