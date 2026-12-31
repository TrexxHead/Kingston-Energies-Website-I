'use client'

import { useState } from 'react'
import { Car } from 'lucide-react'
import CarPhoto from '@/components/garage/CarPhoto'
import TiltRange from '@/components/motion/TiltRange'
import { fmt } from '@/app/my-energy/_components/ui'
import { designFor } from '@/lib/vehicles/designs'
import { photoFor } from '@/lib/vehicles/carPhotos'
import type { Vehicle } from '@/lib/vehicles/vehicle'

/** The same money in each car, and how far it goes. Uses the cost per km already worked out below it. */
export default function MoneyRace({ lanes, vehicle }: { lanes: { k: string; perKm: number; kind: 'petrol' | 'hybrid' | 'ev' }[]; vehicle: Vehicle | null }) {
  const [money, setMoney] = useState(5000)
  const best = Math.max(...lanes.map((l) => 1 / l.perKm))
  const design = vehicle ? designFor(vehicle.make, vehicle.model, vehicle.year) : null
  const photo = photoFor(design?.id)
  const mine = vehicle?.powertrain === 'hev' ? 'petrol' : 'ev'
  return (
    <div className="ke-mr" data-testid="money-race">
      <style>{CSS}</style>
      <h3>How far does J${fmt(money, 0)} take you?</h3>
      <ul>
        {lanes.map((l) => (
          <li key={l.k} data-kind={l.kind}>
            <p><span>{l.k}</span> <strong>{fmt(money / l.perKm, 0)} km</strong></p>
            <div className="ke-mr-lane" aria-hidden>
              {/* The longest lane is full scale at the top of the slider, so moving it moves the cars. */}
              <i style={{ width: `calc(${(1 / l.perKm / best) * (money / 10000) * 100}% * .76)` }}>
                <b>{photo && l.kind === mine ? <CarPhoto photo={photo} colour={vehicle!.colour} label="" /> : <Car size={26} />}</b>
              </i>
            </div>
          </li>
        ))}
      </ul>
      <TiltRange value={money} min={1000} max={10000} step={500} format={(v) => `J$${fmt(v, 0)}`} aria-label="Money to spend" onChange={(e) => setMoney(Number(e.target.value))} />
    </div>
  )
}

const CSS = `
.ke-mr{display:grid;gap:14px;padding-top:4px}
.ke-mr h3{margin:0;font-size:17px;color:var(--ke-ink-strong)}
.ke-mr ul{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.ke-mr li p{display:flex;justify-content:space-between;margin:0 0 4px;font-size:14px;color:var(--ke-dark-text-muted)}
.ke-mr li strong{color:var(--ke-ink-strong);font-size:16px;font-variant-numeric:tabular-nums}
.ke-mr-lane{position:relative;height:38px;border-bottom:2px dashed rgb(var(--ke-fg-rgb) / .25)}
.ke-mr-lane i{position:absolute;left:0;bottom:-2px;height:4px;border-radius:2px;background:var(--ke-warn-text);min-width:4px;transition:width .35s cubic-bezier(.2,.8,.2,1)}
.ke-mr [data-kind=ev] i{background:var(--ke-green-400)}.ke-mr [data-kind=hybrid] i{background:var(--ke-info-text)}
.ke-mr-lane b{position:absolute;left:100%;bottom:2px;display:block;color:var(--ke-ink-strong);line-height:0}
.ke-mr-lane b:has(.ke-cp){width:78px;bottom:0}
@media (prefers-reduced-motion:reduce){.ke-mr-lane i{transition:none}}
`
