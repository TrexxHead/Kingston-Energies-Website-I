'use client'

import { useMemo, useState } from 'react'
import { card, label, input, muted, h2, fmt } from '@/app/my-energy/_components/ui'
import { evCostComparison, type EvCostInput, type EvCostResult } from '@/lib/energy/engine/ev'
import { ownershipComparison, type OwnedVehicle } from '@/lib/energy/engine/ownership'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'

/**
 * Distance sensitivity and multi-year ownership (audit §14.6–14.9).
 * Running costs beyond energy count only when the visitor enters them.
 */

const money = (v: number) => `${v < 0 ? '−' : ''}J$${fmt(Math.abs(Math.round(v)), 0)}`
const n = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/,/g, '')))
const FACTORS = [0.5, 0.75, 1, 1.5, 2]
type VId = OwnedVehicle['id']
type OwnField = 'purchase' | 'servicingPerYear' | 'insurancePerYear' | 'tyresPerYear' | 'resale'
const FIELDS: [OwnField, string][] = [
  ['purchase', 'Price to buy (J$)'],
  ['servicingPerYear', 'Servicing a year (J$)'],
  ['insurancePerYear', 'Insurance a year (J$)'],
  ['tyresPerYear', 'Tyres a year (J$)'],
  ['resale', 'Worth when sold (J$)'],
]

export default function EvOwnership({ base, result }: { base: EvCostInput; result: EvCostResult }) {
  const [years, setYears] = useState('5')
  const [own, setOwn] = useState<Record<VId, Partial<Record<OwnField, string>>>>({ petrol: {}, hybrid: {}, ev: {} })
  const hasHybrid = result.hybridPerYear != null

  const sens = useMemo(
    () =>
      FACTORS.map((f) => {
        const r = evCostComparison({ ...base, kmPerYear: base.kmPerYear * f })
        return { f, km: base.kmPerYear * f, r }
      }),
    [base],
  )

  const vehicles: { id: VId; label: string; energy: number }[] = [
    { id: 'petrol', label: 'Petrol', energy: result.petrolPerYear },
    ...(hasHybrid ? [{ id: 'hybrid' as const, label: 'Hybrid', energy: result.hybridPerYear! }] : []),
    { id: 'ev', label: 'Electric', energy: result.evPerYear },
  ]
  const owned = ownershipComparison(
    n(years) ?? 0,
    vehicles.map((v) => ({ id: v.id, label: v.label, energyPerYear: v.energy, ...Object.fromEntries(FIELDS.map(([k]) => [k, n(own[v.id][k] ?? '')])) })),
  )

  const workings = buildWorkings({
    method: [
      'Energy over the years = each car’s energy cost a year (from the comparison above) × the number of years. Prices are held at today’s — no inflation is added.',
      'Running costs = servicing + insurance + tyres a year × years, counting only the items you entered.',
      'Total = price to buy + energy + running costs − what it is worth when sold.',
      'The ownership saving compares only the items entered for both cars; the energy saving is shown on its own so the two are never mixed.',
      'The distance table re-runs the same calculation at half, three quarters, one and a half and twice your distance.',
    ],
    inputs: [
      { label: 'Years', value: years || '0', source: 'entered' },
      ...vehicles.flatMap((v) =>
        FIELDS.filter(([k]) => n(own[v.id][k] ?? '') != null).map(([k, l]) => ({ label: `${v.label}: ${l.replace(' (J$)', '').toLowerCase()}`, value: `J$${fmt(n(own[v.id][k] ?? '') ?? 0, 0)}`, source: 'entered' as const })),
      ),
    ],
    assumptions: owned.ok ? owned.assumptions.map((a) => a.description) : [],
  })

  return (
    <>
      <section style={{ ...card, display: 'grid', gap: 10 }} aria-labelledby="ev-sens">
        <h2 id="ev-sens" style={h2}>If you drive more or less</h2>
        <div style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label="Sensitivity table">
          <table className="ke-ev-table" data-testid="ev-distance">
            <thead>
              <tr>
                <th scope="col">Km a year</th>
                <th scope="col">Petrol</th>
                {hasHybrid && <th scope="col">Hybrid</th>}
                <th scope="col">Electric</th>
                <th scope="col">EV saves vs petrol</th>
              </tr>
            </thead>
            <tbody>
              {sens.map(({ f, km, r }) => (
                <tr key={f} aria-current={f === 1 ? 'true' : undefined}>
                  <th scope="row">
                    {fmt(km, 0)}
                    {f === 1 ? ' (yours)' : ''}
                  </th>
                  <td>{r.ok ? money(r.value.petrolPerYear) : '—'}</td>
                  {hasHybrid && <td>{r.ok && r.value.hybridPerYear != null ? money(r.value.hybridPerYear) : '—'}</td>}
                  <td>{r.ok ? money(r.value.evPerYear) : '—'}</td>
                  <td>{r.ok ? money(r.value.savingPerYear) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ ...muted, margin: 0, fontSize: 12.5 }}>Energy only. The saving grows with distance — the more you drive, the sooner a higher purchase price is earned back.</p>
      </section>

      <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="ev-own">
        <h2 id="ev-own" style={h2}>Owning it, not just fuelling it</h2>
        <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>Add what you know from quotes and your insurer — anything left blank stays out, and we say so.</p>
        <div style={{ maxWidth: 200 }}>
          <label htmlFor="ev-years" style={label}>Years you’d keep it</label>
          <input id="ev-years" style={input} inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value.replace(/[^\d]/g, ''))} />
        </div>
        <div style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label="Ownership cost table">
          <table className="ke-ev-table" data-testid="ev-ownership">
            <thead>
              <tr>
                <th scope="col" />
                {vehicles.map((v) => (
                  <th key={v.id} scope="col">{v.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FIELDS.map(([k, t]) => (
                <tr key={k}>
                  <th scope="row">{t}</th>
                  {vehicles.map((v) => (
                    <td key={v.id}>
                      <input
                        aria-label={`${v.label}: ${t}`}
                        style={{ ...input, minWidth: 110, padding: '6px 8px' }}
                        inputMode="decimal"
                        placeholder="—"
                        value={own[v.id][k] ?? ''}
                        onChange={(e) => setOwn((o) => ({ ...o, [v.id]: { ...o[v.id], [k]: e.target.value.replace(/[^\d.,]/g, '') } }))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              {owned.ok &&
                (
                  [
                    ['Energy', 'energy'],
                    ['Servicing, insurance, tyres', 'running'],
                    ['Buy minus sell', 'net'],
                    ['Total', 'total'],
                  ] as const
                ).map(([t, k]) => (
                  <tr key={k} className={k === 'total' ? 'is-total' : undefined}>
                    <th scope="row">{t} ({owned.value.years} yrs)</th>
                    {owned.value.rows.map((r) => (
                      <td key={r.id}>{money(k === 'net' ? r.purchase - r.resale : r[k])}</td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {owned.ok ? (
          <>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ke-ink-strong)', display: 'grid', gap: 4 }} data-testid="ev-own-summary">
              {owned.value.vsPetrol.map((s) => (
                <li key={s.id}>
                  {s.id === 'ev' ? 'Electric' : 'Hybrid'} vs petrol over {owned.value.years} years: energy saving <strong>{money(s.energySaving)}</strong>
                  {s.counted.length ? (
                    <>
                      ; with {s.counted.join(', ')} too, <strong>{money(s.ownershipSaving)}</strong>
                    </>
                  ) : (
                    <> — enter the same costs for both cars to see the ownership saving</>
                  )}
                  .
                </li>
              ))}
            </ul>
            <ul style={{ ...muted, fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
              {owned.assumptions.map((a) => (
                <li key={a.id}>{a.description}</li>
              ))}
              {owned.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </>
        ) : (
          <p role="alert" style={muted}>{owned.message}</p>
        )}
        {owned.ok && (<><CalcReliability r={workingsReliability(workings, owned.warnings.length)} /><CalcWorkings w={workings} testId="ev-own-workings" /></>)}
      </section>
    </>
  )
}
