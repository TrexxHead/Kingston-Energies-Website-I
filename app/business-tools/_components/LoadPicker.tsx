'use client'

import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { PICTURED, picSrc } from '@/lib/energy/appliancePictures'
import { fmt } from '@/app/my-energy/_components/ui'

const ITEMS = PICTURED.filter((p) => p.watts != null)
const FIRST = 6

/** For people who don't know their load in kW: tap what runs and the typical watts add up. */
export default function LoadPicker({ onUse }: { onUse: (kw: string) => void }) {
  const [n, setN] = useState<Record<string, number>>({})
  const [all, setAll] = useState(false)
  const total = ITEMS.reduce((a, p) => a + (n[p.key] ?? 0) * p.watts!, 0)
  const bump = (key: string, by: number) => {
    const next = { ...n, [key]: Math.min(50, Math.max(0, (n[key] ?? 0) + by)) }
    setN(next)
    const w = ITEMS.reduce((a, p) => a + (next[p.key] ?? 0) * p.watts!, 0)
    if (w) onUse(String(Math.round(w / 10) / 100))
  }
  return (
    <div className="ke-lp" data-testid="load-picker">
      <style>{CSS}</style>
      <div className="ke-lp-tiles">
        {ITEMS.filter((p, i) => all || i < FIRST || n[p.key]).map((p) => (
          <div key={p.key} data-on={!!n[p.key] || undefined}>
            <button type="button" className="ke-lp-add" onClick={() => bump(p.key, 1)} aria-label={`Add ${p.name}, about ${fmt(p.watts!, 0)} watts`} data-testid={`lp-${p.key}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picSrc(p.pic)} alt="" width={52} height={52} loading="lazy" />
              <span>{p.name}</span>
              <small>{fmt(p.watts!, 0)} W typical</small>
            </button>
            {!!n[p.key] && (
              <div className="ke-lp-step">
                <button type="button" onClick={() => bump(p.key, -1)} aria-label={`One fewer ${p.name}`}><Minus size={14} aria-hidden /></button>
                <b>{n[p.key]}</b>
                <button type="button" onClick={() => bump(p.key, 1)} aria-label={`One more ${p.name}`}><Plus size={14} aria-hidden /></button>
              </div>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="ke-bt-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${ITEMS.length}`}</button>
      {total > 0 && <p aria-live="polite"><strong>{fmt(total / 1000, 2)} kW</strong> with all of that on at once. It’s now your average load above; the real average is usually lower, because fridges and pumps switch off and on.</p>}
    </div>
  )
}

const CSS = `
.ke-lp{display:grid;gap:10px}
.ke-lp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px}
.ke-lp-tiles>div{display:grid;align-content:start;border-radius:16px;border:1.5px solid rgb(var(--ke-fg-rgb) / .12);background:var(--ke-dark-card);overflow:hidden}
.ke-lp-tiles>div[data-on]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 12%,var(--ke-dark-card))}
.ke-lp-add{display:grid;justify-items:center;gap:3px;padding:10px 4px;border:0;background:none;color:var(--ke-ink-strong);font:inherit;font-size:12.5px;cursor:pointer}
.ke-lp-add img{width:52px;height:52px;object-fit:contain}
.ke-lp-add small{font-size:11.5px;color:var(--ke-dark-text-muted)}
.ke-lp-step{display:flex;align-items:center;justify-content:space-between;padding:0 4px 4px}
.ke-lp-step button{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:none;color:var(--ke-ink-strong);cursor:pointer}
.ke-lp-step b{color:var(--ke-ink-strong)}
.ke-lp p{margin:0;font-size:13.5px;line-height:1.5;color:var(--ke-dark-text)}
.ke-lp p strong{color:var(--ke-ink-strong)}
`
