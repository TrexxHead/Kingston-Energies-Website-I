'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { businessOutageCost, BUSINESS_PRESETS } from '@/lib/energy/engine/business'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'
import type { SourcedInput } from '@/lib/energy/reliability'
import { formatJmd } from '@/lib/energy/engine/units'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const pct = (v: string) => { const n = num(v); return n == null ? undefined : n / 100 }

/**
 * Guest outage-cost estimate (audit §19.3) — no sign-in. Inputs are the
 * owner's own figures; presets only say which costs usually matter.
 */
export default function OutageCostCalculator() {
  const [preset, setPreset] = useState('')
  const [f, setF] = useState({ revenue: '', hours: '4', disrupted: '100', recovery: '', margin: '', recoverable: '', labour: '', spoilage: '', restart: '', backup: '', perMonth: '' })
  // Outage length and share stopped start pre-filled; until changed they are shown as assumed.
  const [touched, setTouched] = useState<Set<string>>(() => new Set())
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF({ ...f, [k]: e.target.value.replace(/[^\d.,]/g, '') })
    if (!touched.has(k)) setTouched(new Set(touched).add(k))
  }
  const tips = BUSINESS_PRESETS.find((p) => p.id === preset)

  const r = useMemo(
    () =>
      businessOutageCost({
        revenuePerHour: num(f.revenue) ?? 0,
        outageHours: num(f.hours) ?? 0,
        disruptedShare: pct(f.disrupted) ?? 1,
        recoveryHours: num(f.recovery),
        grossMarginPct: num(f.margin),
        recoverableShare: pct(f.recoverable),
        idleLabourPerHour: num(f.labour),
        spoilage: num(f.spoilage),
        restartCost: num(f.restart),
        backupCoverShare: pct(f.backup),
        outagesPerYear: num(f.perMonth) != null ? (num(f.perMonth) as number) * 12 : undefined,
      }),
    [f],
  )
  const started = (num(f.revenue) ?? 0) > 0

  const LABELS: [keyof typeof f, string, (v: string) => string][] = [
    ['revenue', 'Sales per trading hour', (v) => `J$${v}`],
    ['hours', 'Outage length', (v) => `${v} h`],
    ['disrupted', 'Share of trade that stops', (v) => `${v}%`],
    ['recovery', 'Hours to get back to normal', (v) => `${v} h`],
    ['margin', 'Gross margin', (v) => `${v}%`],
    ['recoverable', 'Sales made up later', (v) => `${v}%`],
    ['labour', 'Idle wages', (v) => `J$${v} an hour`],
    ['spoilage', 'Stock thrown away', (v) => `J$${v}`],
    ['restart', 'Restart costs', (v) => `J$${v}`],
    ['backup', 'Trade backup keeps going', (v) => `${v}%`],
    ['perMonth', 'Outages a month', (v) => v],
  ]
  const PREFILLED = new Set<string>(['hours', 'disrupted'])
  const sourced: SourcedInput[] = LABELS.filter(([k]) => f[k].trim() !== '').map(([k, l, show]) => ({
    label: l,
    value: show(f[k]),
    source: PREFILLED.has(k) && !touched.has(k) ? 'assumed' : 'entered',
  }))
  const workings = buildWorkings({
    method: [
      'Revenue at risk = sales per hour × share that stops × (1 − backup cover) × (outage + recovery hours).',
      'A lost sale only costs its gross margin, and sales customers make up later aren’t lost.',
      'Direct costs = idle wages × outage hours + stock thrown away + restart costs.',
      'A year = one outage × outages a month × 12.',
    ],
    inputs: sourced,
    assumptions: r.ok ? r.assumptions.map((a) => a.description) : [],
  })

  return (
    <section id="outage-calculator" className="ke-oc" aria-labelledby="oc-title">
      <style>{CSS}</style>
      <div className="ke-oc-in">
        <div>
          <h2 id="oc-title">What does one outage cost you?</h2>
          <p className="ke-oc-muted">No sign-in. Use your own figures. Only the outage length and share of trade start filled in — change them to match yours.</p>
          <label className="ke-oc-f">Type of business (optional)
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>
              <option value="">Choose…</option>
              {BUSINESS_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          {tips && (
            <ul className="ke-oc-tips" aria-label={`What usually matters for a ${tips.label.toLowerCase()}`}>
              {tips.tips.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
          <fieldset>
            <legend>The outage</legend>
            <div className="ke-oc-row">
              <F id="oc-rev" l="Sales per trading hour (J$)" v={f.revenue} on={set('revenue')} />
              <F id="oc-h" l="Outage length (hours)" v={f.hours} on={set('hours')} />
            </div>
            <div className="ke-oc-row">
              <F id="oc-dis" l="Share of trade that stops (%)" v={f.disrupted} on={set('disrupted')} />
              <F id="oc-rec" l="Hours to get back to normal after" v={f.recovery} on={set('recovery')} hint="optional" />
            </div>
          </fieldset>
          <fieldset>
            <legend>What it really costs</legend>
            <div className="ke-oc-row">
              <F id="oc-m" l="Gross margin (%)" v={f.margin} on={set('margin')} hint="sales − cost of goods" />
              <F id="oc-rc" l="Sales customers make up later (%)" v={f.recoverable} on={set('recoverable')} hint="optional" />
            </div>
            <div className="ke-oc-row">
              <F id="oc-l" l="Wages for idle staff (J$ per hour)" v={f.labour} on={set('labour')} hint="optional" />
              <F id="oc-s" l={`Stock thrown away (J$)${tips?.spoilageLikely ? ' — often the big one' : ''}`} v={f.spoilage} on={set('spoilage')} hint="optional" />
            </div>
            <div className="ke-oc-row">
              <F id="oc-r" l="Restart costs (J$)" v={f.restart} on={set('restart')} hint="call-outs, re-stocking" />
              <F id="oc-b" l="Trade your current backup keeps going (%)" v={f.backup} on={set('backup')} hint="0 if none" />
            </div>
            <F id="oc-pm" l="Outages like this per month" v={f.perMonth} on={set('perMonth')} hint="optional, for a yearly figure" />
          </fieldset>
        </div>

        <div className="ke-oc-out" aria-live="polite">
          {!started ? (
            <p className="ke-oc-muted">Enter your sales per hour to begin.</p>
          ) : !r.ok ? (
            <p role="alert" className="ke-oc-warn">{r.message}</p>
          ) : (
            <>
              <div className="ke-oc-big">
                <small>Revenue at risk</small>
                <b data-testid="oc-risk">{formatJmd(Math.round(r.value.revenueAtRisk))}</b>
                <span>sales affected over {r.value.hoursAffected} hour{r.value.hoursAffected === 1 ? '' : 's'}</span>
              </div>
              <div className="ke-oc-big is-loss">
                <small>Actual loss</small>
                <b data-testid="oc-loss">{r.value.economicLoss != null ? formatJmd(Math.round(r.value.economicLoss)) : 'Needs your margin'}</b>
                <span>lost profit + wages + spoilage + restart</span>
              </div>
              <table className="ke-oc-table">
                <caption>How the loss is made up</caption>
                <tbody>
                  <tr><th scope="row">Sales lost for good</th><td>{formatJmd(Math.round(r.value.lostSales))}</td></tr>
                  <tr><th scope="row">Profit on those sales</th><td>{r.value.lostGrossProfit != null ? formatJmd(Math.round(r.value.lostGrossProfit)) : '—'}</td></tr>
                  <tr><th scope="row">Idle wages</th><td>{formatJmd(Math.round(r.value.directCosts.idleLabour))}</td></tr>
                  <tr><th scope="row">Spoilage</th><td>{formatJmd(Math.round(r.value.directCosts.spoilage))}</td></tr>
                  <tr><th scope="row">Restart</th><td>{formatJmd(Math.round(r.value.directCosts.restart))}</td></tr>
                </tbody>
              </table>
              {r.value.perYear && (
                <p className="ke-oc-year">
                  Over a year: <strong>{r.value.perYear.economicLoss != null ? formatJmd(Math.round(r.value.perYear.economicLoss)) : formatJmd(Math.round(r.value.perYear.revenueAtRisk)) + ' at risk'}</strong>
                </p>
              )}
              {r.warnings.map((w) => <p key={w} className="ke-oc-warn">{w}</p>)}
              <CalcReliability r={workingsReliability(workings, r.warnings.length)} /><CalcWorkings w={workings} />
              <div className="ke-oc-actions">
                <Link href="/contact?for=business" className="ke-oc-btn">Talk to us about backup</Link>
                <Link href="/hub/energy-checkup" className="ke-oc-ghost">Full business checkup (sign in to save)</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function F({ id, l, v, on, hint }: { id: string; l: string; v: string; on: (e: { target: { value: string } }) => void; hint?: string }) {
  return (
    <label className="ke-oc-f" htmlFor={id}>
      {l}
      <input id={id} inputMode="decimal" value={v} onChange={on} placeholder={hint} />
    </label>
  )
}

const CSS = `
.ke-oc{max-width:1240px;margin:0 auto;padding:24px var(--ke-gutter) 64px;scroll-margin-top:80px}
.ke-oc-in{display:grid;grid-template-columns:1.1fr .9fr;gap:28px;align-items:start}
.ke-oc h2{font-family:var(--font-display);font-weight:800;font-size:clamp(26px,3.6vw,38px);color:var(--ke-ink-strong);margin:0}
.ke-oc-muted{color:rgb(var(--ke-text-rgb) / .68);margin:8px 0 16px}
.ke-oc fieldset{border:1px solid rgb(var(--ke-fg-rgb) / .1);border-radius:18px;padding:14px 16px 16px;margin:16px 0 0;display:grid;gap:12px}
.ke-oc legend{padding:0 6px;font-family:var(--font-mono);font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--ke-accent-text)}
.ke-oc-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ke-oc-f{display:grid;gap:6px;font-size:13px;font-weight:600;color:rgb(var(--ke-text-rgb) / .85)}
.ke-oc-f input,.ke-oc-f select{min-height:44px;border-radius:12px;border:1px solid rgb(var(--ke-fg-rgb) / .18);background:rgb(var(--ke-bg-rgb) / .55);color:var(--ke-ink-strong);padding:8px 12px;font:inherit;font-weight:400}
.ke-oc-f select option{color:#111}
.ke-oc-tips{margin:10px 0 0;padding:12px 14px 12px 30px;border-radius:14px;background:rgba(84,183,245,.08);border:1px solid rgba(84,183,245,.25);color:rgb(var(--ke-text-rgb) / .85);font-size:13.5px;display:grid;gap:4px}
.ke-oc-out{position:sticky;top:84px;display:grid;gap:12px;padding:20px;border-radius:22px;background:color-mix(in srgb,var(--ke-green-500) 8%,var(--ke-dark-card));border:1px solid rgba(163,214,50,.35)}
.ke-oc-big{display:grid;gap:2px;padding:14px 16px;border-radius:16px;background:rgb(var(--ke-fg-rgb) / .04)}
.ke-oc-big small{font-family:var(--font-mono);font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:rgb(var(--ke-text-rgb) / .7)}
.ke-oc-big b{font-family:var(--font-display);font-size:30px;color:var(--ke-ink-strong)}
.ke-oc-big.is-loss b{color:var(--ke-tone-green)}
.ke-oc-big span{font-size:12.5px;color:rgb(var(--ke-text-rgb) / max(.62, var(--ke-text-min-a)))}
.ke-oc-table{width:100%;border-collapse:collapse;font-size:14px}
.ke-oc-table caption{text-align:left;font-weight:600;color:var(--ke-ink-strong);margin-bottom:6px}
.ke-oc-table th{text-align:left;font-weight:400;color:rgb(var(--ke-text-rgb) / .72);padding:5px 0}
.ke-oc-table td{text-align:right;color:var(--ke-ink-strong);padding:5px 0}
.ke-oc-table tr+tr{border-top:1px solid rgb(var(--ke-fg-rgb) / .07)}
.ke-oc-year{margin:0;color:var(--ke-ink-strong)}
.ke-oc-warn{margin:0;color:var(--ke-amber-text);font-size:13.5px}
.ke-oc details{font-size:13px;color:rgb(var(--ke-text-rgb) / .72)}
.ke-oc summary{cursor:pointer;color:var(--ke-accent-text);font-weight:600}
.ke-oc-actions{display:flex;flex-wrap:wrap;gap:10px}
.ke-oc-btn{min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:999px;background:var(--ke-green-400);color:#06210f;font-weight:700;text-decoration:none}
.ke-oc-ghost{min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .25);color:var(--ke-ink-strong);text-decoration:none;font-size:14px}
@media (max-width:900px){.ke-oc-in{grid-template-columns:1fr}.ke-oc-out{position:static}.ke-oc{padding:16px 16px 48px}}
@media (max-width:560px){.ke-oc-row{grid-template-columns:1fr}}
`
