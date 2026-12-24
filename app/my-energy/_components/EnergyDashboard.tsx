'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { EnergyProfile, ProfileProperty } from '@/lib/energy/profileSchema'
import { buildDashboard, type DashBattery, type DashBill } from '@/lib/energy/dashboard'
import { loadSavedEstimates } from '@/lib/solar/report'
import { loadCachedContent, loadChecked } from '@/app/hub/storm-prep/_lib/checklist'
import { muted, h2, fmt } from './ui'

/**
 * "Your energy overview" (audit §8.1) — the first thing on My Energy. Each
 * figure opens to show how it was worked out; anything we can't support
 * from what's been entered says what it needs instead.
 */
export default function EnergyDashboard({ profile, property }: { profile: EnergyProfile; property: ProfileProperty | null }) {
  const [bills, setBills] = useState<DashBill[]>([])
  const [battery, setBattery] = useState<DashBattery | null>(null)
  const [solar, setSolar] = useState<{ kwp: number; annualKwh: number | null; date: string } | null>(null)
  const [storm, setStorm] = useState({ done: 0, total: 0 })

  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem('ke-bill-history-v1') ?? '[]')
      if (Array.isArray(b)) setBills(b)
    } catch {
      /* storage unavailable */
    }
    try {
      const s = JSON.parse(localStorage.getItem('ke-storm-ready-backup-v1') ?? 'null')
      if (s && s.cap) setBattery({ cap: String(s.cap), basis: s.basis ?? 'nominal', path: s.path ?? 'ac', cont: s.cont, surge: s.surge, reserve: s.reserve })
    } catch {
      /* storage unavailable */
    }
    const est = loadSavedEstimates()[0]
    if (est) setSolar({ kwp: est.system.kwp, annualKwh: est.production?.base ?? null, date: est.date })
    try {
      const items = loadCachedContent().checklist
      const ticked = loadChecked()
      setStorm({ done: items.filter((i) => ticked.has(i.id)).length, total: items.length })
    } catch {
      /* storage unavailable */
    }
  }, [])

  const { metrics, reconcile, reconcileNote } = useMemo(() => buildDashboard({ property, bills, battery, solar, storm }), [property, bills, battery, solar, storm])
  void profile

  return (
    <section className="ke-db" aria-labelledby="db-title" data-testid="energy-dashboard">
      <style>{CSS}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <h2 id="db-title" style={h2}>Your energy overview{property ? ` — ${property.name}` : ''}</h2>
        <span style={{ ...muted, fontSize: 12.5 }}>Tap a figure to see how it was worked out.</span>
      </div>
      <div className="ke-db-grid">
        {metrics.map((m) => (
          <details key={m.id} className="ke-db-tile" data-testid={`db-${m.id}`}>
            <summary>
              <span className="ke-db-label">{m.label}</span>
              {m.value ? <strong>{m.value}</strong> : <span className="ke-db-needs">{m.needs}</span>}
              {m.detail && <span className="ke-db-detail">{m.detail}</span>}
            </summary>
            <div className="ke-db-how">
              <span className="ke-db-hhead">How this was worked out</span>
              <ul>{m.how.map((h) => <li key={h}>{h}</li>)}</ul>
              <Link href={m.href}>{m.value ? 'Open' : 'Add this'} <ArrowRight size={13} aria-hidden /></Link>
            </div>
          </details>
        ))}
      </div>

      <div className="ke-db-rec" data-testid="db-reconcile">
        <h3 style={{ ...h2, fontSize: 17 }}>Your bill vs your equipment</h3>
        {reconcile ? (
          <>
            <p style={{ margin: '6px 0 0', color: 'var(--ke-ink-strong)', fontSize: 15 }}>
              {reconcile.status === 'over' ? (
                <>Your equipment list adds up to <strong>{fmt(reconcile.explainedKwh, 0)} kWh</strong> — more than the <strong>{fmt(reconcile.billedKwh, 0)} kWh</strong> on your bill.</>
              ) : (
                <>Your equipment explains <strong>{fmt(Math.min(reconcile.explainedKwh, reconcile.billedKwh), 0)} of {fmt(reconcile.billedKwh, 0)} kWh</strong> on your latest bill{reconcile.status === 'gap' ? <> — <strong>{fmt(reconcile.unexplainedKwh, 0)} kWh unexplained</strong>.</> : ' — a close match.'}</>
              )}
            </p>
            <div className="ke-db-bar" role="img" aria-label={`${Math.round(Math.min(1, reconcile.explainedShare) * 100)}% explained`}>
              <span style={{ width: `${Math.min(100, reconcile.explainedShare * 100)}%` }} />
            </div>
            <p style={{ ...muted, margin: '6px 0 0', fontSize: 12.5 }}>
              Over {reconcile.days} billing days. Your list’s range is {fmt(reconcile.explainedRangeKwh.low, 0)}–{fmt(reconcile.explainedRangeKwh.high, 0)} kWh; within 10% of the bill counts as explained.
              {reconcile.top.length > 0 && <> Biggest on your list: {reconcile.top.map((t) => `${t.name} (${fmt(t.shareOfBill * 100, 0)}% of the bill)`).join(', ')}.</>}
            </p>
            {reconcile.hints.length > 0 && (
              <ul style={{ margin: '10px 0 0', paddingLeft: 18, ...muted, fontSize: 13.5 }}>
                {reconcile.hints.map((h) => <li key={h}>{h}</li>)}
              </ul>
            )}
          </>
        ) : (
          <p style={{ ...muted, margin: '6px 0 0' }}>{reconcileNote}</p>
        )}
      </div>
    </section>
  )
}

const CSS = `
.ke-db{display:grid;gap:14px}
.ke-db-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px;align-items:start}
.ke-db-tile{border-radius:16px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline);transition:border-color .15s}
.ke-db-tile[open],.ke-db-tile:hover{border-color:var(--ke-green-400)}
.ke-db-tile summary{list-style:none;cursor:pointer;display:grid;gap:3px;padding:14px 16px}
.ke-db-tile summary::-webkit-details-marker{display:none}
.ke-db-tile summary:focus-visible{outline:2px solid var(--ke-green-400);outline-offset:2px;border-radius:16px}
.ke-db-label{font-size:12.5px;color:var(--ke-accent-text);font-weight:600}
.ke-db-tile strong{font-family:var(--font-display);font-size:21px;color:var(--ke-ink-strong);line-height:1.2}
.ke-db-needs{font-size:14px;color:var(--ke-dark-text-muted);font-style:italic}
.ke-db-detail{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-db-how{padding:0 16px 14px;font-size:13px;color:var(--ke-dark-text-muted);line-height:1.5}
.ke-db-how ul{margin:4px 0 8px;padding-left:16px}
.ke-db-hhead{font-weight:600;color:var(--ke-ink-strong);font-size:12.5px}
.ke-db-how a{display:inline-flex;align-items:center;gap:4px;color:var(--ke-accent-text);font-weight:600;text-decoration:none}
.ke-db-rec{padding:16px;border-radius:16px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-db-bar{height:8px;border-radius:999px;background:rgb(var(--ke-fg-rgb) / .1);margin-top:10px;overflow:hidden}
.ke-db-bar span{display:block;height:100%;background:var(--ke-green-400);border-radius:999px}
`
