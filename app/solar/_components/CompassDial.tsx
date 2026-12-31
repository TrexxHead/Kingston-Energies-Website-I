'use client'

import { Sun } from 'lucide-react'
import { FACINGS } from './RoofDetails'

/** Turn the roof to face the way yours does. South sits at the bottom, where the midday sun is for most of the year. */
export default function CompassDial({ value, onChange }: { value: number; onChange: (aspect: number) => void }) {
  const at = FACINGS.find((f) => f.aspect === value) ?? FACINGS[0]
  return (
    <div className="ke-cd" data-testid="solar-compass">
      <style>{CSS}</style>
      <div className="ke-cd-ring" role="radiogroup" aria-label="Which way does the best side of your roof face?">
        {FACINGS.map((f) => {
          const a = ((f.aspect + 90) * Math.PI) / 180 // aspect 0 = south = straight down
          return (
            <button key={f.label} type="button" role="radio" aria-checked={f.aspect === value} aria-label={f.label} onClick={() => onChange(f.aspect)} style={{ left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` }}>
              {f.label.split('-').map((w) => w[0].toUpperCase()).join('')}
            </button>
          )
        })}
        <span className="ke-cd-roof" aria-hidden style={{ transform: `translate(-50%,-50%) rotate(${value}deg)` }}><i /><Sun size={15} /></span>
      </div>
      <p>Faces <strong>{at.label.toLowerCase()}</strong></p>
    </div>
  )
}

const CSS = `
.ke-cd{display:grid;justify-items:center;gap:6px}
.ke-cd-ring{position:relative;width:188px;height:188px;border-radius:50%;border:1px solid rgb(var(--ke-fg-rgb) / .16);background:rgb(var(--ke-fg-rgb) / .03)}
.ke-cd-ring button{position:absolute;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:0;background:transparent;color:var(--ke-dark-text);font-weight:600;font-size:12.5px;cursor:pointer}
.ke-cd-ring button:hover{background:rgb(var(--ke-fg-rgb) / .1)}
.ke-cd-ring button[aria-checked=true]{background:var(--ke-green-400);color:#0d1714}
.ke-cd-roof{position:absolute;left:50%;top:50%;width:62px;height:62px;transition:transform .45s cubic-bezier(.2,.9,.2,1.1);display:grid;place-items:end center;color:var(--ke-amber-text)}
.ke-cd-roof i{position:absolute;left:4px;right:4px;top:6px;height:36px;border-radius:4px;background:repeating-linear-gradient(90deg,rgb(255 255 255 / .22) 0 1px,transparent 1px 9px),linear-gradient(#5b6b75 0 50%,#1f3a68 50%)}
.ke-cd p{margin:0;font-size:13.5px;color:var(--ke-dark-text-muted)}.ke-cd p strong{color:var(--ke-ink-strong)}
@media (prefers-reduced-motion:reduce){.ke-cd-roof{transition:none}}
`
