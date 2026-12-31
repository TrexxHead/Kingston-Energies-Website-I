'use client'

import Link from 'next/link'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import TiltRange from '@/components/motion/TiltRange'
import { PANEL_SIZES } from '@/lib/energy/engine/roofLayout'
import { card, fmt } from '@/app/my-energy/_components/ui'

/**
 * The answer first: drag the number of panels and watch the roof, the output
 * and the share of your use change together. Everything comes from the same
 * figures as the detailed estimate below.
 */
export default function SolarPlay({ modules, max, suggested, start, watts, onWatts, kwp, monthlyKwh, usage, usageKwh, usageNote, onUsage, onModules, saving, price, loading }: {
  modules: number
  max: number
  suggested: number | null
  /** Where it starts without a bill to size to. */
  start: number
  watts: number
  onWatts: (w: number) => void
  kwp: number
  monthlyKwh: number | null
  usage: string
  usageKwh: number
  usageNote: string | null
  onUsage: (v: string) => void
  onModules: (n: number | null) => void
  saving: { low: number; high: number } | null
  price: { low: number; high: number } | null
  loading: boolean
}) {
  const share = monthlyKwh != null && usage.trim() && usageKwh > 0 ? monthlyKwh / usageKwh : null
  const k = (v: number) => `J$${fmt(Math.round(v / 100) * 100, 0)}`
  return (
    <section style={{ ...card, display: 'grid', gap: 20 }} aria-labelledby="play-title" data-testid="solar-play" id="solar-play">
      <style>{CSS}</style>
      <div className="ke-sp-head">
        <h2 id="play-title">
          {monthlyKwh != null ? <>{modules} panels make about <em>{fmt(monthlyKwh, 0)} kWh</em> a month</> : loading ? `${modules} panels. Checking the sun here…` : `Room for ${modules} panels`}
        </h2>
        <p>{fmt(kwp, 1)} kW system{modules === max ? ', the most this roof holds' : suggested === modules ? ', sized to your use' : suggested == null && modules === start ? ', a starting size. Add your use to fit it to you' : ''}</p>
      </div>

      {max > 1 && (
        <div className="ke-sp-slide">
          <div className="ke-sp-run">
            <button type="button" aria-label="One panel fewer" disabled={modules <= 1} onClick={() => onModules(modules - 1)}><Minus size={18} aria-hidden /></button>
            <TiltRange value={modules} min={1} max={max} step={1} format={(n) => `${n} panel${n === 1 ? '' : 's'}`} aria-label="Number of panels" onChange={(e) => onModules(Number(e.target.value))} />
            <button type="button" aria-label="One panel more" disabled={modules >= max} onClick={() => onModules(modules + 1)}><Plus size={18} aria-hidden /></button>
          </div>
          <p>
            {modules < max ? <button type="button" onClick={() => onModules(max)}>Fill the roof ({max})</button> : <span>With paths and clear edges, {max} is the most that fits.</span>}
            {(suggested ?? start) !== modules && <button type="button" onClick={() => onModules(null)}><RotateCcw size={14} aria-hidden /> Back to {suggested ?? start}{suggested != null ? ', sized to your use' : ''}</button>}
          </p>
        </div>
      )}

      <div className="ke-sp-size" role="group" aria-label="Panel size">
        <span>Panel size</span>
        {PANEL_SIZES.map((q) => (
          <button key={q.watts} type="button" className="ke-chip" aria-pressed={watts === q.watts} aria-label={`${q.watts} watt panels, about ${q.longM.toFixed(2)} by ${q.shortM.toFixed(2)} metres`} onClick={() => onWatts(q.watts)}>{q.watts} W</button>
        ))}
        <small>{(() => { const q = PANEL_SIZES.find((x) => x.watts === watts); return q ? `About ${q.longM.toFixed(2)} × ${q.shortM.toFixed(2)} m each, a typical size. Your quote names the actual panel.` : 'Your own panel size.' })()}</small>
      </div>

      <div className="ke-sp-grid">
        <div>
          <label htmlFor="sp-usage">What you use a month</label>
          <span className="ke-sp-use"><input id="sp-usage" inputMode="numeric" value={usage} placeholder="kWh on your JPS bill" onChange={(e) => onUsage(e.target.value.replace(/[^\d.]/g, ''))} /> kWh</span>
          <small>{usageNote ?? <Link href="/bill-explainer?view=all">Add your JPS bills to fill this in</Link>}</small>
        </div>
        <div>
          <span className="ke-sp-k">Covers</span>
          <strong>{share == null ? '–' : `${fmt(Math.min(share, 9.99) * 100, 0)}%`}</strong>
          <span className="ke-sp-bar" aria-hidden><i style={{ transform: `scaleX(${Math.min(1, share ?? 0)})` }} /></span>
          <small>{share == null ? 'Add what you use' : share >= 1 ? 'of your use over a year' : 'of your use over a year. JPS supplies the rest'}</small>
        </div>
        {saving && (
          <div>
            <span className="ke-sp-k">Off your bill</span>
            <strong>{k(saving.low / 12)}</strong>
            <small>a month or more. Up to {k(saving.high / 12)} with a battery or net billing</small>
          </div>
        )}
        {price && (
          <div>
            <span className="ke-sp-k">Fitted price</span>
            <strong>{k(price.low)}</strong>
            <small>to {k(price.high)}</small>
          </div>
        )}
      </div>
    </section>
  )
}

const CSS = `
.ke-sp-head h2{margin:0;font-family:var(--font-display);font-weight:800;font-size:clamp(24px,4vw,38px);line-height:1.12;letter-spacing:-.025em;color:var(--ke-ink-strong);text-wrap:balance}
.ke-sp-head em{font-style:normal;color:var(--ke-accent-text)}
.ke-sp-head p{margin:6px 0 0;font-size:15px;color:var(--ke-dark-text-muted)}
.ke-sp-slide{display:grid;gap:8px;justify-items:start}
.ke-sp-slide .ke-tilt{width:100%}
.ke-sp-run{display:flex;align-items:center;gap:12px;width:100%}.ke-sp-run>:nth-child(2){flex:1;min-width:0}.ke-sp-slide .ke-sp-run button{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;border:1px solid rgb(var(--ke-fg-rgb) / .22);color:var(--ke-ink-strong)}.ke-sp-run button:disabled{opacity:.35;cursor:default}
.ke-sp-slide p{display:flex;flex-wrap:wrap;gap:4px 20px;margin:0;font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-sp-size{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;color:var(--ke-dark-text-muted)}.ke-sp-size small{flex-basis:100%;font-size:12.5px}
.ke-sp-slide button{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0;border:0;background:none;color:var(--ke-accent-text);font-weight:600;font-size:13.5px;cursor:pointer}
.ke-sp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:20px 28px}
.ke-sp-grid>div{display:grid;gap:4px;align-content:start}
.ke-sp-grid label,.ke-sp-k{font-size:13px;color:var(--ke-dark-text-muted)}
.ke-sp-grid strong{font-family:var(--font-display);font-weight:800;font-size:26px;line-height:1.2;letter-spacing:-.02em;color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-sp-grid small{font-size:12.5px;line-height:1.45;color:var(--ke-dark-text-muted)}
.ke-sp-grid small a{color:var(--ke-accent-text);font-weight:600}
.ke-sp-use{display:flex;align-items:center;gap:8px;color:var(--ke-dark-text-muted);font-size:14px}
.ke-sp-use input{width:100%;min-width:0;height:42px;padding:0 12px;border-radius:10px;border:1px solid rgb(var(--ke-fg-rgb) / .22);background:rgb(var(--ke-fg-rgb) / .04);color:var(--ke-ink-strong);font-size:16px}
.ke-sp-bar{position:relative;height:8px;border-radius:4px;background:rgb(var(--ke-fg-rgb) / .1);overflow:hidden}
.ke-sp-bar i{position:absolute;inset:0;transform-origin:0 50%;background:var(--ke-green-400);transition:transform .35s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion:reduce){.ke-sp-bar i{transition:none}}
`
