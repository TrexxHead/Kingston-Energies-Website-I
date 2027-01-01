'use client'

import { useEffect, useState } from 'react'
import { cardStyle, h3Style } from '../../ui/card'
import { errorText, fetchJson } from '@/lib/net/loadState'
import type { BillPatterns, FieldAccuracy, UsePattern } from '@/lib/bills/learning'

interface Insights { patterns: BillPatterns; accuracy: FieldAccuracy[]; hint: string; minHomes: number }

const muted = { color: 'var(--color-text-muted)', fontSize: 13, margin: 0, lineHeight: 1.55 } as const
const cell = { padding: '8px 10px', borderBottom: '1px solid var(--color-border)', textAlign: 'right', whiteSpace: 'nowrap' } as const
const n = (v: number, d = 1) => v.toLocaleString('en-JM', { maximumFractionDigits: d, minimumFractionDigits: 0 })

/** What customers' bills have taught Jordyn: group figures only, never one customer. */
export default function BillInsightsSection() {
  const [d, setD] = useState<Insights | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetchJson<Insights>('/api/admin/bill-insights').then(setD, (e) => setError(errorText(e, 'bill insights')))
  }, [])
  if (error) return <p role="alert" style={muted}>{error}</p>
  if (!d) return <p role="status" style={muted}>Loading bill insights…</p>
  const { patterns: p } = d
  const uses: [string, UsePattern][] = [...(p.all ? ([['All homes', p.all]] as [string, UsePattern][]) : []), ...Object.entries(p.byPeople).map(([k, v]) => [`${k} at home`, v] as [string, UsePattern]), ...Object.entries(p.byParish)]
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <section style={{ ...cardStyle, display: 'grid', gap: 8 }}>
        <h3 style={h3Style}>What Jordyn has learned</h3>
        <p style={{ ...muted, fontSize: 14 }}>
          {p.bills ? `${n(p.bills, 0)} bills from ${n(p.homes, 0)} home${p.homes === 1 ? '' : 's'} in the last 18 months.` : 'No bills shared yet.'} Jordyn uses these figures when she explains a bill. She never quotes a group of fewer than {d.minHomes} homes.
        </p>
        <p style={muted}>Customers can switch sharing off. Nothing here can be traced to a name, account or address, and it never changes the approved JPS tariff.</p>
      </section>

      <section style={{ ...cardStyle, display: 'grid', gap: 10 }}>
        <h3 style={h3Style}>Electricity used a day</h3>
        {uses.length ? (
          <Table head={['Group', 'Homes', 'Lower quarter', 'Middle', 'Upper quarter']} rows={uses.map(([k, u]) => [k, n(u.homes, 0), `${n(u.kwhPerDay.low)} kWh`, `${n(u.kwhPerDay.middle)} kWh`, `${n(u.kwhPerDay.high)} kWh`])} />
        ) : (
          <p style={muted}>Shows once {d.minHomes} homes have shared bills.</p>
        )}
      </section>

      <section style={{ ...cardStyle, display: 'grid', gap: 10 }}>
        <h3 style={h3Style}>What customers paid per kWh</h3>
        {p.prices.length ? (
          <Table head={['Month', 'Homes', 'Whole bill', 'Fuel rate']} rows={p.prices.map((x) => [x.month, n(x.homes, 0), `J$${n(x.pricePerKwh, 2)}`, x.fuelRatePerKwh == null ? 'n/a' : `J$${n(x.fuelRatePerKwh, 2)}`])} />
        ) : (
          <p style={muted}>Shows for each month with at least {d.minHomes} homes. Compare it with your approved tariff to spot a missed change.</p>
        )}
      </section>

      <section style={{ ...cardStyle, display: 'grid', gap: 10 }}>
        <h3 style={h3Style}>How well bills are being read</h3>
        {d.accuracy.length ? (
          <Table head={['Figure', 'Read', 'Corrected', 'Missed', 'Sure but wrong']} rows={d.accuracy.map((a) => [a.label, n(a.reads, 0), n(a.corrected, 0), n(a.missed, 0), n(a.sureButWrong, 0)])} />
        ) : (
          <p style={muted}>Shows once customers have checked some bills read from photos.</p>
        )}
        <p style={muted}>{d.hint ? `The reader is now being told: “${d.hint}”` : 'When customers keep correcting the same figure, the reader is told to take more care with it.'}</p>
      </section>
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" style={{ ...cell, textAlign: i ? 'right' : 'left', fontWeight: 600, color: 'var(--color-text-muted)', fontSize: 13 }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => (i ? <td key={i} style={cell}>{c}</td> : <th key={i} scope="row" style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{c}</th>))}</tr>)}</tbody>
      </table>
    </div>
  )
}
