'use client'

import { PAINT } from '@/lib/vehicles/vehicle'

/** Paint swatches plus any colour. Twelve in all, so they fill one row or two even ones. */
export default function PaintPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const mine = !PAINT.some((p) => p.hex === value.toLowerCase())
  return (
    <div className="ke-pp" role="group" aria-label="Paint colour">
      <style>{CSS}</style>
      {PAINT.map((p) => (
        <button key={p.hex} type="button" title={p.name} aria-label={p.name} aria-pressed={value.toLowerCase() === p.hex} onClick={() => onChange(p.hex)}>
          <i style={{ background: p.hex }} />
        </button>
      ))}
      <label title="Any colour" data-on={mine || undefined}>
        <i style={mine ? { background: value } : undefined} />
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Pick any colour" />
      </label>
    </div>
  )
}

const CSS = `
.ke-pp{display:grid;grid-template-columns:repeat(12,minmax(0,36px));justify-content:center;padding:0 12px 10px}
.ke-pp button,.ke-pp label{position:relative;display:grid;place-items:center;height:36px;padding:0;border:0;background:transparent;cursor:pointer}
.ke-pp i{width:24px;height:24px;border-radius:50%;border:1.5px solid rgb(var(--ke-fg-rgb) / .3);transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.ke-pp button:hover i,.ke-pp label:hover i{transform:scale(1.12)}
.ke-pp button[aria-pressed=true] i,.ke-pp label[data-on] i{box-shadow:0 0 0 2px var(--ke-dark-raised),0 0 0 4px var(--ke-green-400)}
.ke-pp button:focus-visible,.ke-pp label:focus-within{outline:2px solid var(--ke-green-400);outline-offset:-2px;border-radius:10px}
.ke-pp label i{background:conic-gradient(#e5484d,#f2b705,#30a46c,#0091ff,#8e4ec6,#e5484d)}
.ke-pp input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
@media (max-width:560px){.ke-pp{grid-template-columns:repeat(6,minmax(0,44px))}.ke-pp button,.ke-pp label{height:40px}}
@media (prefers-reduced-motion:reduce){.ke-pp i{transition:none}}
`
