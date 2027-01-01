'use client'

import { useId, useState } from 'react'

const HEART = 'M12 21s-7.5-4.7-9.6-9.2C.9 8.5 2.6 4.5 6.3 4.1 8.7 3.9 10.8 5.2 12 7.200c1.2-2 3.3-3.3 5.7-3.1 3.7.4 5.4 4.4 3.9 7.700C19.5 16.3 12 21 12 21z'
const WAVE = 'M-24 0c4-2.6 8-2.6 12 0s8 2.6 12 0 8-2.6 12 0 8 2.6 12 0 8-2.6 12 0 8 2.6 12 0V30H-24z'

/** Heart that fills with sloshing liquid when saved and drains when removed. Decorative: the button around it carries the label. */
export default function LiquidHeart({ on, size = 18 }: { on: boolean; size?: number }) {
  const id = useId().replace(/:/g, '')
  // Already-saved hearts are simply full on load; the pour only plays after a change.
  const [first] = useState(on)
  const [changed, setChanged] = useState(false)
  if (on !== first && !changed) setChanged(true)
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="ke-heart" data-on={on || undefined} data-changed={changed || undefined}>
      <clipPath id={id}><path d={HEART} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <g className="ke-heart-level">
          <path className="ke-heart-back" d={WAVE} />
          <path className="ke-heart-front" d={WAVE} />
        </g>
      </g>
      <path className="ke-heart-line" d={HEART} fill="none" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}
