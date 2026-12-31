'use client'

import { useMemo, useState } from 'react'
import { CalendarX2, Gauge, Trophy } from 'lucide-react'
import { card, fmt, h2, input, label, muted } from '@/app/my-energy/_components/ui'
import Glide from '@/components/motion/Glide'
import { compareBills } from '@/lib/energy/engine/bills'
import type { BillHistoryAnalysis, HistoryRow } from '@/lib/energy/engine/billHistory'
import { monthName } from '@/lib/bills/breakdown'

/** A set of bills at a glance: the totals, one chart with three views, what changed between any two, and what to look at. */

const MEASURES = {
  use: { tab: 'Use a day', unit: 'kWh a day', of: (r: HistoryRow) => r.kwhPerDay, text: (v: number) => `${fmt(v, 1)} kWh a day`, tick: (v: number) => fmt(v, v < 10 ? 1 : 0) },
  cost: { tab: 'Bill', unit: 'J$, current charges', of: (r: HistoryRow) => r.bill.currentCharges, text: (v: number) => `J$${fmt(v, 0)}`, tick: (v: number) => (v >= 1000 ? `${fmt(v / 1000, v < 10_000 ? 1 : 0)}k` : fmt(v, 0)) },
  price: { tab: 'Price', unit: 'J$ per kWh, everything included', of: (r: HistoryRow) => (r.kwh > 0 ? r.bill.currentCharges / r.kwh : 0), text: (v: number) => `J$${fmt(v, 2)} per kWh`, tick: (v: number) => fmt(v, 0) },
} as const
type Measure = keyof typeof MEASURES

const money = (v: number) => `J$${fmt(Math.abs(v), 0)}`
const signed = (v: number) => `${v < 0 ? '−' : '+'}${money(v)}`

export default function BillBreakdown({ a, warnings, keptCount }: { a: BillHistoryAnalysis; warnings: string[]; keptCount: number }) {
  const rows = a.rows
  const many = rows.length > 1
  const [measure, setMeasure] = useState<Measure>('use')
  const [at, setAt] = useState<number | null>(null)
  const [pair, setPair] = useState<[string, string] | null>(null)
  const id = (r: HistoryRow) => `${r.bill.periodStart}|${r.bill.periodEnd}`
  const find = (k: string | undefined, d: number) => rows.find((r) => id(r) === k) ?? rows[Math.max(0, d)]
  const from = find(pair?.[0], rows.length - 2)
  const to = find(pair?.[1], rows.length - 1)
  const cmp = useMemo(() => (many && from !== to ? compareBills(from.bill, to.bill) : null), [many, from, to])

  return (
    <section style={{ ...card, display: 'grid', gap: 22 }} aria-labelledby="bd-title" data-testid="bill-breakdown">
      <style>{CSS}</style>
      <div>
        <h2 id="bd-title" style={{ ...h2, fontSize: 24 }}>{many ? `${rows.length} bills, ${monthName(rows[0].month, 'short')} to ${monthName(rows[rows.length - 1].month, 'short')}` : monthName(rows[0].month)}</h2>
        {keptCount > 0 && <p style={{ ...muted, margin: '4px 0 0', fontSize: 13 }}>Includes {keptCount} you kept earlier.</p>}
      </div>

      <dl className="ke-bd-tiles">
        <div><dt>Charged</dt><dd>J${fmt(a.totalCharges, 0)}</dd></div>
        <div><dt>Used</dt><dd>{fmt(a.totalKwh, 0)} <small>kWh</small></dd></div>
        <div><dt>Each day</dt><dd>{fmt(a.kwhPerDay, 1)} <small>kWh</small></dd></div>
        <div><dt>Each kWh</dt><dd>{a.averagePricePerKwh == null ? 'n/a' : `J$${fmt(a.averagePricePerKwh, 2)}`}</dd></div>
      </dl>

      {many && (
        <>
          <div>
            <div role="group" aria-label="What the chart shows" className="ke-bd-tabs">
              <Glide bg="color-mix(in srgb, var(--ke-green-400) 16%, transparent)" border="var(--ke-green-400)" />
              {(Object.keys(MEASURES) as Measure[]).map((m) => (
                <button key={m} type="button" aria-pressed={measure === m} onClick={() => setMeasure(m)}>{MEASURES[m].tab}</button>
              ))}
            </div>
            <Bars rows={rows} m={MEASURES[measure]} at={at} onAt={setAt} />
            <details className="ke-bd-more">
              <summary>Show as a table</summary>
              <div style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label="Every bill">
                <table className="ke-bd-table">
                  <thead><tr><th scope="col">Month</th><th scope="col">Days</th><th scope="col">kWh</th><th scope="col">kWh a day</th><th scope="col">Charges</th><th scope="col">Per kWh</th></tr></thead>
                  <tbody>
                    {[...rows].reverse().map((r) => (
                      <tr key={id(r)}>
                        <th scope="row">{monthName(r.month, 'short')}{r.bill.readingType === 'estimated' ? ' (est.)' : ''}</th>
                        <td>{r.days}</td><td>{fmt(r.kwh, 0)}</td><td>{fmt(r.kwhPerDay, 1)}</td><td>J${fmt(r.bill.currentCharges, 0)}</td><td>{r.kwh > 0 ? `J$${fmt(r.bill.currentCharges / r.kwh, 2)}` : 'n/a'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <h3 className="ke-bd-h3">What changed?</h3>
            <div className="ke-bd-pick">
              {([['From', from, 0], ['To', to, 1]] as const).map(([t, r, n]) => (
                <div key={t}>
                  <label htmlFor={`bd-${t}`} style={label}>{t}</label>
                  <select id={`bd-${t}`} style={input} value={id(r)} onChange={(e) => setPair(n ? [id(from), e.target.value] : [e.target.value, id(to)])}>
                    {rows.map((x) => <option key={id(x)} value={id(x)}>{monthName(x.month, 'short')}</option>)}
                  </select>
                </div>
              ))}
            </div>
            {from === to ? <p style={{ ...muted, margin: 0 }}>Pick two different months.</p> : cmp && !cmp.ok ? <p style={{ ...muted, margin: 0 }}>{cmp.message}</p> : cmp?.ok ? <Change c={cmp.value.effects} total={cmp.value.currentChargesChange} /> : null}
          </div>
        </>
      )}

      <Notes a={a} warnings={warnings} />
    </section>
  )
}

function Bars({ rows, m, at, onAt }: { rows: HistoryRow[]; m: (typeof MEASURES)[Measure]; at: number | null; onAt: (i: number | null) => void }) {
  const values = rows.map(m.of)
  const max = Math.max(...values, 0.001) * 1.08
  const avg = values.reduce((x, y) => x + y, 0) / values.length
  const every = Math.ceil(rows.length / 4)
  const hi = values.indexOf(Math.max(...values))
  const shown = at ?? rows.length - 1
  const move = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    onAt(Math.min(rows.length - 1, Math.max(0, shown + d)))
  }
  const say = (i: number) => `${monthName(rows[i].month)}: ${m.text(values[i])}`
  return (
    <figure style={{ margin: 0 }}>
      <p className="ke-bd-now" aria-live="polite">
        <strong>{m.text(values[shown])}</strong> <span>{monthName(rows[shown].month)}{rows[shown].bill.readingType === 'estimated' ? ', estimated reading' : ''}</span>
      </p>
      <div className="ke-bd-plot">
        <div className="ke-bd-axis" aria-hidden>{[1, 0.5, 0].map((f) => <span key={f}>{m.tick(max * f)}</span>)}</div>
        <div className="ke-bd-bars" role="slider" tabIndex={0} aria-label={`Bills, ${m.unit}. Use the left and right arrows to read each one.`} aria-valuemin={1} aria-valuemax={rows.length} aria-valuenow={shown + 1} aria-valuetext={say(shown)} onKeyDown={move} onPointerLeave={() => onAt(null)}>
          <i className="ke-bd-avg" style={{ bottom: `${(avg / max) * 100}%` }} aria-hidden />
          {values.map((v, i) => (
            <span key={rows[i].bill.periodEnd + i} data-on={i === shown || undefined} data-est={rows[i].bill.readingType === 'estimated' || undefined} onPointerEnter={() => onAt(i)} onPointerDown={() => onAt(i)}>
              <b style={{ height: `${(v / max) * 100}%`, transitionDelay: `${Math.min(i * 12, 240)}ms` }}>{i === hi && <em>highest</em>}</b>
            </span>
          ))}
        </div>
        <div className="ke-bd-x" aria-hidden>{rows.map((r, i) => <span key={r.bill.periodEnd + i}>{(rows.length - 1 - i) % every === 0 ? monthName(r.month, 'short').replace(/ 20/, ' ’') : ''}</span>)}</div>
      </div>
      <figcaption style={{ ...muted, fontSize: 12.5, marginTop: 6 }}>Shown in {m.unit}. The dashed line is your average{rows.some((r) => r.bill.readingType === 'estimated') ? '; striped bars used an estimated reading' : ''}.</figcaption>
    </figure>
  )
}

function Change({ c, total }: { c: { period: number; consumption: number; price: number; fixed: number }; total: number }) {
  const parts = [
    { k: 'Your use', v: c.consumption, up: 'You used more each day', down: 'You used less each day' },
    { k: 'JPS price', v: c.price, up: 'Each kWh cost more', down: 'Each kWh cost less' },
    { k: 'Days on the bill', v: c.period, up: 'More days', down: 'Fewer days' },
    { k: 'Customer charge', v: c.fixed, up: 'It went up', down: 'It went down' },
  ].filter((p) => Math.abs(p.v) >= 1)
  const max = Math.max(...parts.map((p) => Math.abs(p.v)), 1)
  return (
    <div style={{ display: 'grid', gap: 12 }} data-testid="bill-change">
      <p className="ke-bd-total">The bill went {total < 0 ? 'down' : 'up'} by <strong>{money(total)}</strong>.</p>
      <ul className="ke-bd-why">
        {parts.map((p) => (
          <li key={p.k}>
            <span><strong>{p.k}</strong><small>{p.v < 0 ? p.down : p.up}</small></span>
            <span className="ke-bd-track" aria-hidden><i data-down={p.v < 0 || undefined} style={{ width: `${(Math.abs(p.v) / max) * 50}%` }} /></span>
            <b>{signed(p.v)}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Notes({ a, warnings }: { a: BillHistoryAnalysis; warnings: string[] }) {
  const d = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('en-JM', { day: 'numeric', month: 'short', year: 'numeric' })
  const b = a.beatYourBest
  return (
    <div className="ke-bd-notes">
      {b && (
        <div>
          <Trophy size={18} aria-hidden />
          <p><strong>Beat your best.</strong> {monthName(b.month)} was your lowest, at {fmt(b.kwhPerDay, 1)} kWh a day. Match it every month and you’d use about {fmt(b.kwhSavedPerMonth, 0)} kWh less, worth about J${fmt(b.savedPerMonth, 0)} a month at your latest price.</p>
        </div>
      )}
      {a.year && (
        <div>
          <Gauge size={18} aria-hidden />
          <p><strong>Your last year.</strong> {fmt(a.year.kwh, 0)} kWh and J${fmt(a.year.charges, 0)}, added up from your bills over {a.year.days} days. It’s the right figure for sizing solar.</p>
        </div>
      )}
      {(a.gaps.length > 0 || a.unusual.length > 0 || warnings.length > 0) && (
        <div>
          <CalendarX2 size={18} aria-hidden />
          <div>
            <p><strong>Worth a look</strong></p>
            <ul>
              {a.unusual.map((u) => <li key={u.row.bill.periodEnd}>{monthName(u.row.month)} was {fmt(Math.abs(u.pct), 0)}% {u.pct > 0 ? 'above' : 'below'} your middle month.</li>)}
              {a.gaps.map((g) => <li key={g.from}>No bill for {d(g.from)} to {d(g.to)}.</li>)}
              {warnings.filter((w) => !w.startsWith('Some months are missing')).map((w) => <li key={w}>{w}</li>)}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

const CSS = `
.ke-bd-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin:0}
.ke-bd-tiles dt{font-size:13px;color:var(--ke-dark-text-muted)}
.ke-bd-tiles dd{margin:2px 0 0;font-family:var(--font-display);font-weight:800;font-size:clamp(20px,3vw,27px);letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-bd-tiles small{font-size:13px;font-weight:600;letter-spacing:0;color:var(--ke-dark-text-muted)}
.ke-bd-tabs{position:relative;display:inline-flex;gap:4px;padding:4px;border-radius:999px;border:1px solid var(--ke-dark-hairline)}
.ke-bd-tabs button{height:34px;padding:0 14px;border:0;border-radius:999px;background:transparent;color:var(--ke-dark-text);font-weight:600;font-size:13.5px;cursor:pointer;position:relative}
.ke-bd-now{margin:14px 0 4px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.ke-bd-now strong{font-family:var(--font-display);font-size:20px;color:var(--ke-ink-strong)}
.ke-bd-now span{font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-bd-plot{display:grid;grid-template-columns:auto 1fr;gap:0 8px}
.ke-bd-axis{display:flex;flex-direction:column;justify-content:space-between;height:190px;font-size:11.5px;color:var(--ke-dark-text-muted);text-align:right}
.ke-bd-bars{position:relative;display:flex;height:190px;border-bottom:1px solid rgb(var(--ke-fg-rgb) / .2);touch-action:pan-y;outline-offset:4px;background:linear-gradient(rgb(var(--ke-fg-rgb) / .08) 1px,transparent 1px) 0 0/100% 50%}
.ke-bd-bars>span{flex:1;display:flex;align-items:flex-end;justify-content:center;padding:0 1px;cursor:default;min-width:0}
.ke-bd-bars b{position:relative;display:block;width:100%;max-width:34px;min-height:2px;border-radius:4px 4px 0 0;background:var(--ke-green-400);opacity:.6;transition:height .5s cubic-bezier(.2,.8,.2,1),opacity .15s}
.ke-bd-bars [data-on] b{opacity:1}
.ke-bd-bars [data-est] b{background:repeating-linear-gradient(135deg,var(--ke-green-400) 0 4px,color-mix(in srgb,var(--ke-green-400) 45%,transparent) 4px 8px)}
.ke-bd-bars em{position:absolute;bottom:calc(100% + 1px);left:50%;transform:translateX(-50%);font-style:normal;font-size:11px;font-weight:600;color:var(--ke-ink-strong);white-space:nowrap}
.ke-bd-bars>span:first-of-type em{left:0;transform:none}.ke-bd-bars>span:last-of-type em{left:auto;right:0;transform:none}
.ke-bd-avg{position:absolute;left:0;right:0;border-top:1.5px dashed rgb(var(--ke-fg-rgb) / .45);z-index:1;pointer-events:none}
.ke-bd-x{grid-column:2;display:flex;padding-top:6px;font-size:11.5px;color:var(--ke-dark-text-muted)}
.ke-bd-x span{flex:1;min-width:0;display:flex;justify-content:center;white-space:nowrap}
.ke-bd-x span:last-child{justify-content:flex-end}
.ke-bd-more{margin-top:8px}.ke-bd-more summary{cursor:pointer;font-size:13.5px;font-weight:600;color:var(--ke-accent-text)}
.ke-bd-table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}
.ke-bd-table th,.ke-bd-table td{padding:7px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--ke-dark-hairline);color:var(--ke-ink-strong);font-weight:400}
.ke-bd-table thead th{color:var(--ke-dark-text-muted);font-weight:600}
.ke-bd-table th:first-child{text-align:left}
.ke-bd-h3{margin:0;font-size:17px;font-weight:700;color:var(--ke-ink-strong)}
.ke-bd-pick{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:440px}
.ke-bd-total{margin:0;font-size:16px;color:var(--ke-dark-text)}.ke-bd-total strong{color:var(--ke-ink-strong)}
.ke-bd-why{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.ke-bd-why li{display:grid;grid-template-columns:150px 1fr 92px;gap:12px;align-items:center}
.ke-bd-why li>span:first-child{display:grid}
.ke-bd-why strong{font-size:14px;color:var(--ke-ink-strong)}.ke-bd-why small{font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-bd-why b{text-align:right;font-size:14.5px;color:var(--ke-ink-strong);white-space:nowrap}
.ke-bd-track{position:relative;height:14px;background:linear-gradient(rgb(var(--ke-fg-rgb) / .3),rgb(var(--ke-fg-rgb) / .3)) 50% 0/1px 100% no-repeat}
.ke-bd-track i{position:absolute;top:0;bottom:0;left:50%;border-radius:0 4px 4px 0;background:var(--ke-warn-text);transition:width .4s cubic-bezier(.2,.8,.2,1)}
.ke-bd-track i[data-down]{left:auto;right:50%;border-radius:4px 0 0 4px;background:var(--ke-green-400)}
.ke-bd-notes{display:grid;gap:14px}.ke-bd-notes:empty{display:none}
.ke-bd-notes>div{display:grid;grid-template-columns:auto 1fr;gap:12px;font-size:14px;line-height:1.55;color:var(--ke-dark-text)}
.ke-bd-notes svg{color:var(--ke-accent-text);margin-top:2px}
.ke-bd-notes p{margin:0}.ke-bd-notes strong{color:var(--ke-ink-strong)}.ke-bd-notes ul{margin:4px 0 0;padding-left:18px}
@media (max-width:600px){.ke-bd-tiles{grid-template-columns:1fr 1fr}.ke-bd-why li{grid-template-columns:1fr auto;gap:4px 12px}.ke-bd-track{grid-column:1/-1;grid-row:2}}
@media (prefers-reduced-motion:reduce){.ke-bd-bars b,.ke-bd-track i{transition:none}}
`
