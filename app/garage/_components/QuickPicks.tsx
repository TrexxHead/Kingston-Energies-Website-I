'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import CarPhoto from '@/components/garage/CarPhoto'
import Glide from '@/components/motion/Glide'
import { QUICK_PICKS, type QuickPick } from '@/lib/vehicles/quickPicks'

/** Tap the car you drive. Anything not pictured goes through search, VIN or typing it in. */
export default function QuickPicks({ onPick, onOther }: { onPick: (p: QuickPick) => void; onOther: () => void }) {
  const [kind, setKind] = useState<'bev' | 'hev'>('bev')
  return (
    <section aria-labelledby="qp-title" style={{ display: 'grid', gap: 16 }} data-testid="quick-picks">
      <style>{CSS}</style>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 id="qp-title" className="ke-qp-h">Which one do you drive?</h2>
        <div className="ke-qp-kind" role="group" aria-label="Type of car">
          <Glide bg="color-mix(in srgb, var(--ke-green-400) 16%, transparent)" border="var(--ke-green-400)" />
          <button type="button" aria-pressed={kind === 'bev'} onClick={() => setKind('bev')}>Electric</button>
          <button type="button" aria-pressed={kind === 'hev'} onClick={() => setKind('hev')}>Hybrid</button>
        </div>
      </div>
      <ul className="ke-qp">
        {QUICK_PICKS.filter((p) => p.powertrain === kind).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)}>
              <CarPhoto photo={p.photo} colour="#d9dde0" label="" />
              <span><strong>{p.model}</strong> {p.make}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="is-other" onClick={onOther} data-testid="quick-other">
            <Plus size={26} aria-hidden />
            <span><strong>Something else</strong> Search, VIN or type it in</span>
          </button>
        </li>
      </ul>
    </section>
  )
}

const CSS = `
.ke-qp-h{margin:0;font-family:var(--font-display);font-weight:700;font-size:24px;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-qp-kind{position:relative;display:inline-flex;gap:4px;padding:4px;border-radius:999px;border:1px solid var(--ke-dark-hairline)}
.ke-qp-kind button{position:relative;height:36px;padding:0 18px;border:0;border-radius:999px;background:transparent;color:var(--ke-dark-text);font-weight:600;font-size:14px;cursor:pointer}
.ke-qp{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
.ke-qp li,.ke-qp button{width:100%;height:100%}
.ke-qp button{display:grid;align-content:space-between;gap:8px;padding:16px 14px 14px;border-radius:18px;border:1px solid var(--ke-dark-hairline);background:var(--ke-dark-card);color:var(--ke-dark-text-muted);text-align:left;font-size:13.5px;cursor:pointer;transition:border-color .15s,transform .25s cubic-bezier(.2,.8,.2,1)}
.ke-qp button:hover{border-color:var(--ke-green-400)}
.ke-qp button:hover .ke-cp{transform:translateX(6px)}
.ke-qp .ke-cp{transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.ke-qp strong{display:block;font-size:16px;color:var(--ke-ink-strong)}
.ke-qp .is-other{align-content:center;justify-items:start;border-style:dashed;border-color:rgb(var(--ke-fg-rgb) / .28)}
.ke-qp .is-other svg{color:var(--ke-accent-text)}
@media (max-width:520px){.ke-qp{grid-template-columns:1fr 1fr;gap:10px}.ke-qp button{padding:12px 10px}}
@media (prefers-reduced-motion:reduce){.ke-qp button:hover .ke-cp{transform:none}}
`
