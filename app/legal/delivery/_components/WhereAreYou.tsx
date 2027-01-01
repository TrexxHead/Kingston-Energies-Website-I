'use client'

import { useState } from 'react'
import { PARISHES, FREE_DELIVERY_THRESHOLD, baseDeliveryFee, collectionNote, deliveryCourier, deliveryTimeframe } from '@/lib/delivery'
import { fmt } from '@/lib/catalog'

/** Pick a parish, get that parish's price and time. Same rules as checkout. */
export default function WhereAreYou() {
  const [parish, setParish] = useState('Kingston')
  return (
    <div className="ke-wy">
      <style>{CSS}</style>
      <label htmlFor="wy-parish">Where are you?</label>
      <select id="wy-parish" value={parish} onChange={(e) => setParish(e.target.value)}>
        {PARISHES.map((p) => <option key={p}>{p}</option>)}
      </select>
      <dl aria-live="polite" data-testid="wy-answer">
        {(['standard', 'express'] as const).map((m) => (
          <div key={m}>
            <dt>{m === 'standard' ? 'Standard' : 'Express'}</dt>
            <dd><b>{fmt(baseDeliveryFee(m, parish))}</b>{deliveryTimeframe(m, parish)}{m === 'standard' && <small>Free from {fmt(FREE_DELIVERY_THRESHOLD)}</small>}</dd>
          </div>
        ))}
      </dl>
      <p>{deliveryCourier('standard', parish) === 'Knutsford Express' ? '' : 'Our own courier. '}{collectionNote('standard', parish)}</p>
    </div>
  )
}

const CSS = `
.ke-wy{margin:24px 0 8px;padding:clamp(18px,4vw,26px);border-radius:22px;background:var(--color-surface);border:1px solid var(--color-border)}
.ke-wy label{display:block;font-family:var(--font-display);font-weight:700;font-size:20px}
.ke-wy select{color-scheme:var(--ke-scheme);width:100%;min-height:52px;margin-top:10px;padding:0 14px;border-radius:14px;border:1.5px solid var(--color-border);background:var(--color-bg);color:var(--color-text);font:inherit;font-size:17px;font-weight:600}
.ke-wy dl{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:20px 0 0}
.ke-wy dt{font-size:14.5px;color:var(--color-text-muted)}
.ke-wy dd{margin:0;font-size:14.5px;line-height:1.45}
.ke-wy dd b{display:block;font-family:var(--font-display);font-weight:800;font-size:clamp(26px,6vw,34px);letter-spacing:-.02em;line-height:1.2}
.ke-wy dd small{display:block;font-size:13.5px;font-weight:600;color:var(--color-primary-strong)}
.ke-wy p{margin:16px 0 0;font-size:14.5px;line-height:1.5;color:var(--color-text-muted)}
`
