import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import GeneratorCalc from './_components/GeneratorCalc'
import PumpCalc from './_components/PumpCalc'

export const metadata = {
  title: 'Energy tools for businesses and farms in Jamaica',
  description: 'Generator fuel use, runtime and cost per kWh from your manual’s figures; solar water-pump sizing for your parish; and your business electricity bill explained.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Business & farm tools' }])

export default function BusinessToolsPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 1100, margin: '0 auto', padding: '72px 20px 28px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--ke-accent-text)' }}>BUSINESS &amp; FARM</div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,56px)', lineHeight: 1.04, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '16px 0 0' }}>
            Energy tools for work
          </h1>
          <p style={{ fontSize: 17, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '18px 0 0', maxWidth: 680 }}>
            What your generator really costs to run, how much solar a water pump needs, and — in the <Link href="/bill-explainer" style={{ color: 'var(--ke-accent-text)' }}>Bill Explainer</Link> — what’s driving your business electricity bill. Plan backup for a shop or office in <Link href="/business-power-continuity" style={{ color: 'var(--ke-accent-text)' }}>business power continuity</Link>.
          </p>
        </section>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 20px 80px', display: 'grid', gap: 20 }}>
          <GeneratorCalc />
          <PumpCalc />
        </div>
      </main>
      <Footer />
    </div>
  )
}

const CSS = `
.ke-bt-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end}
.ke-bt-result{display:grid;gap:12px;padding:18px;border-radius:16px;background:rgba(63,157,42,.07);border:1px solid rgba(110,200,90,.22)}
.ke-bt-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.ke-bt-tiles div{display:grid;gap:3px}
.ke-bt-tiles span{font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-bt-tiles strong{font-family:var(--font-display);font-size:22px;color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-bt-tiles small{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-bt-method{margin:0;font-size:13.5px;color:var(--ke-dark-text);padding:8px 10px;border-radius:10px;background:rgb(var(--ke-fg-rgb) / .04)}
.ke-bt-more>summary{cursor:pointer;color:var(--ke-accent-text);font-weight:600;font-size:14.5px}
.ke-bt-seg{display:inline-flex;gap:4px;padding:4px;border-radius:999px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid rgb(var(--ke-fg-rgb) / .1);justify-self:start;flex-wrap:wrap}
.ke-bt-seg button{border:0;border-radius:999px;padding:8px 14px;background:transparent;color:var(--ke-dark-text);font:inherit;font-size:14px;cursor:pointer}
.ke-bt-seg button[aria-checked=true]{background:var(--ke-green-400);color:#0d1714;font-weight:700}
.ke-bt-step{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto 34px;gap:8px;align-items:center;max-width:440px}
.ke-bt-icon{display:grid;place-items:center;width:34px;height:38px;border-radius:8px;background:none;border:1px solid rgb(var(--ke-fg-rgb) / .12);color:var(--ke-dark-text-muted);cursor:pointer}
.ke-bt-link{display:inline-flex;gap:5px;align-items:center;background:none;border:0;padding:0;color:var(--ke-accent-text);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;justify-self:start}
.ke-bt-group{border:1px solid rgb(var(--ke-fg-rgb) / .08);border-radius:12px;padding:10px 12px 12px;margin:0}
.ke-bt-group legend{font-size:13px;color:var(--ke-dark-text-muted);padding:0 6px}
.ke-bt-table{width:100%;border-collapse:collapse;font-size:13.5px;color:var(--ke-dark-text)}
.ke-bt-table th,.ke-bt-table td{text-align:left;padding:8px 6px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .08);vertical-align:top}
.ke-bt-table td{font-variant-numeric:tabular-nums;white-space:nowrap}
.ke-bt-table thead th{font-size:12px;color:var(--ke-dark-text-muted);font-weight:600;white-space:nowrap}
.ke-bt-table small{display:block;font-weight:400;color:var(--ke-dark-text-muted);font-size:12px;white-space:normal;max-width:220px}
`
