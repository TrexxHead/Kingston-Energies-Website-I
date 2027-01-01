'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BedDouble, Monitor, Pill, Scissors, ShoppingCart, Snowflake, Sparkles, Store, Tractor, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import { businessOutageCost, BUSINESS_PRESETS } from '@/lib/energy/engine/business'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import SlideField from '@/components/calc/SlideField'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'
import type { SourcedInput } from '@/lib/energy/reliability'
import { formatJmd } from '@/lib/energy/engine/units'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const ICONS: Record<string, LucideIcon> = { restaurant: UtensilsCrossed, supermarket: ShoppingCart, barbershop: Scissors, salon: Sparkles, pharmacy: Pill, office: Monitor, farm: Tractor, cold_storage: Snowflake, retail: Store, guesthouse: BedDouble }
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
  const set = (k: keyof typeof f) => (v: string) => {
    setF({ ...f, [k]: v })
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

  const v = r.ok ? r.value : null
  const parts: [string, number][] = v
    ? ([['Profit on lost sales', v.lostGrossProfit ?? 0], ['Idle wages', v.directCosts.idleLabour], ['Stock thrown away', v.directCosts.spoilage], ['Restart', v.directCosts.restart]] as [string, number][]).filter(([, n]) => n > 0)
    : []
  const big = Math.max(1, ...parts.map(([, n]) => n))

  return (
    <section id="outage-calculator" className="ke-oc" aria-label="Outage cost calculator">
      <style>{CSS}</style>
      <div className="ke-oc-in">
        <div className="ke-oc-a">
          <div role="group" aria-label="Type of business" className="ke-oc-types">
            {BUSINESS_PRESETS.map((p) => {
              const Icon = ICONS[p.id] ?? Store
              return <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => setPreset(preset === p.id ? '' : p.id)}><Icon size={22} aria-hidden />{p.label.split(' / ')[0]}</button>
            })}
          </div>
          {tips && (
            <ul className="ke-oc-tips" aria-label={`What usually matters for a ${tips.label.toLowerCase()}`}>
              {tips.tips.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
          <SlideField id="oc-rev" text="Sales in a normal hour" unit="J$" value={f.revenue} onChange={set('revenue')} min={0} max={200_000} step={1_000} hint="A day’s sales divided by the hours you open. Type a bigger figure if you need to." />
          <SlideField id="oc-h" text="How long the light is gone" unit="hours" value={f.hours} onChange={set('hours')} min={0.5} max={24} step={0.5} picks={[{ label: 'A short cut', value: 1 }, { label: 'Half a day', value: 4 }, { label: 'All day', value: 10 }]} />
          <SlideField id="oc-dis" text="How much of your trade stops" unit="%" value={f.disrupted} onChange={set('disrupted')} min={0} max={100} step={5} />
          <SlideField id="oc-m" text="What you keep from each sale" unit="%" value={f.margin} onChange={set('margin')} min={0} max={100} step={1} hint="Gross margin: the price less what the goods cost you. Needed for the real loss." />
        </div>

        <div className="ke-oc-out" aria-live="polite">
          {!started ? (
            <>
              <h2>Your answer appears here</h2>
              <p>Start with the sales slider.</p>
            </>
          ) : !v ? (
            <p role="alert" className="ke-oc-warn">{r.ok ? '' : r.message}</p>
          ) : (
            <>
              <div>
                <h2>{v.economicLoss != null ? 'One outage costs you about' : 'Sales at risk in one outage'}</h2>
                <b className="ke-oc-big" data-testid="oc-loss">{formatJmd(Math.round(v.economicLoss ?? v.revenueAtRisk))}</b>
                <p>
                  {v.economicLoss != null
                    ? <>from <span data-testid="oc-risk">{formatJmd(Math.round(v.revenueAtRisk))}</span> of sales affected over {v.hoursAffected} hour{v.hoursAffected === 1 ? '' : 's'}.</>
                    : <>This is not the loss yet. Set what you keep from each sale to see that.</>}
                </p>
              </div>
              {parts.length > 1 && (
                <ul className="ke-oc-parts">
                  {parts.map(([l, n]) => <li key={l}><span>{l}</span><b>{formatJmd(Math.round(n))}</b><i style={{ width: `${Math.max(2, (n / big) * 100)}%` }} /></li>)}
                </ul>
              )}
              {v.perYear && (
                <p className="ke-oc-year">
                  About <strong>{formatJmd(Math.round(v.perYear.economicLoss ?? v.perYear.revenueAtRisk))}</strong> {v.perYear.economicLoss != null ? 'a year' : 'of sales at risk a year'}. Backup that costs less than this over its life is worth pricing.
                </p>
              )}
              <CalcReliability r={workingsReliability(workings, r.ok ? r.warnings.length : 0)} /><CalcWorkings w={workings} />
              <Link href="/contact?for=business" className="ke-oc-btn">Talk to us about backup</Link>
            </>
          )}
        </div>

        <details className="ke-oc-more" open={tips?.spoilageLikely || undefined}>
          <summary>Add stock, wages and how often it happens</summary>
          <div>
            <SlideField id="oc-s" text="Stock thrown away" unit="J$" value={f.spoilage} onChange={set('spoilage')} min={0} max={500_000} step={5_000} hint={tips?.spoilageLikely ? 'Often the biggest part for this kind of business.' : undefined} />
            <SlideField id="oc-l" text="Wages for staff who can’t work" unit="J$/hour" value={f.labour} onChange={set('labour')} min={0} max={30_000} step={500} />
            <SlideField id="oc-pm" text="Outages like this" unit="a month" value={f.perMonth} onChange={set('perMonth')} min={0} max={20} step={1} />
            <SlideField id="oc-rec" text="Time to get back to normal after" unit="hours" value={f.recovery} onChange={set('recovery')} min={0} max={12} step={0.5} />
            <SlideField id="oc-rc" text="Sales customers make up later" unit="%" value={f.recoverable} onChange={set('recoverable')} min={0} max={100} step={5} />
            <SlideField id="oc-r" text="Getting started again" unit="J$" value={f.restart} onChange={set('restart')} min={0} max={200_000} step={1_000} hint="Call-outs, resets, re-stocking." />
            <SlideField id="oc-b" text="Trade your current backup keeps going" unit="%" value={f.backup} onChange={set('backup')} min={0} max={100} step={5} />
          </div>
        </details>
      </div>
    </section>
  )
}

const CSS = `
.ke-oc{max-width:1160px;margin:0 auto;padding:0 var(--ke-gutter) 24px;scroll-margin-top:80px}
.ke-oc-in{display:grid;grid-template-columns:1.15fr .85fr;grid-template-areas:"a o" "m o";gap:28px 40px;align-items:start}
.ke-oc-a{grid-area:a;display:grid;gap:24px}
.ke-oc-types{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.ke-oc-types button{display:grid;justify-items:center;align-content:center;gap:8px;min-height:84px;padding:10px 4px;border-radius:16px;border:1.5px solid rgb(var(--ke-fg-rgb) / .14);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer}
.ke-oc-types button svg{color:var(--ke-accent-text)}
.ke-oc-types button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 14%,var(--ke-dark-card))}
.ke-oc-tips{margin:0;padding:0 0 0 18px;font-size:15px;line-height:1.5;display:grid;gap:3px}
.ke-oc-out{grid-area:o;position:sticky;top:84px;display:grid;gap:16px;padding:24px;border-radius:24px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-oc-out h2{margin:0;font-family:var(--font-display);font-weight:700;font-size:18px;color:var(--ke-ink-strong)}
.ke-oc-out p{margin:4px 0 0;font-size:15px;line-height:1.5}
.ke-oc-big{display:block;margin-top:4px;font-family:var(--font-display);font-weight:800;font-size:clamp(36px,5vw,52px);letter-spacing:-.03em;line-height:1.1;color:var(--ke-accent-text)}
.ke-oc-parts{list-style:none;margin:0;padding:0;display:grid;gap:12px;font-size:14.5px}
.ke-oc-parts li{display:grid;grid-template-columns:1fr auto;gap:4px 12px}
.ke-oc-parts b{color:var(--ke-ink-strong)}
.ke-oc-parts i{grid-column:1/-1;height:8px;border-radius:4px;background:var(--ke-green-400)}
.ke-oc-year strong{color:var(--ke-ink-strong)}
.ke-oc-warn{color:var(--ke-amber-text)}
.ke-root .ke-oc-btn{display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:999px;background:var(--color-primary);color:var(--color-primary-contrast);font-family:var(--font-display);font-weight:700;text-decoration:none}
.ke-oc-more{grid-area:m;border-top:1px solid rgb(var(--ke-fg-rgb) / .16)}
.ke-oc-more>summary{display:flex;align-items:center;min-height:56px;cursor:pointer;font-family:var(--font-display);font-weight:700;font-size:17px;color:var(--ke-ink-strong)}
.ke-oc-more>summary::after{content:"+";margin-left:auto;font-size:24px;font-weight:500}
.ke-oc-more[open]>summary::after{content:"–"}
.ke-oc-more>div{display:grid;gap:24px;padding:8px 0 20px}
@media (max-width:900px){.ke-oc-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"a" "o" "m"}.ke-oc-out{position:static;padding:20px}}
@media (max-width:560px){.ke-oc-types{grid-template-columns:repeat(3,1fr)}}
`
