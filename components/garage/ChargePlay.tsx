'use client'

import { useState } from 'react'
import TiltRange from '@/components/motion/TiltRange'
import { fmt } from '@/app/my-energy/_components/ui'
import { chargeSession } from '@/lib/energy/engine/ev'
import { usableRange } from '@/lib/energy/engine/evRange'
import { plugsIn, type Vehicle } from '@/lib/vehicles/vehicle'

const hours = (m: number) => (m < 90 ? `${Math.round(m / 5) * 5} min` : `${fmt(m / 60, 1)} h`)

/** Slide the battery and see how far it goes and what topping it up takes. Only for cars whose battery and energy use are known. */
export default function ChargePlay({ v, pricePerKwh, onEdit }: { v: Vehicle; pricePerKwh: number | null; onEdit: () => void }) {
  const [pct, setPct] = useState(60)
  if (!plugsIn(v.powertrain)) return null
  const kwh100 = v.specs.kwhPer100km?.value
  const full = kwh100 ? usableRange({ usableKwh: v.specs.usableKwh?.value, nominalKwh: v.specs.batteryKwh?.value, healthPct: v.batteryHealthPct, kwhPer100km: kwh100 }) : null
  if (!full?.ok)
    return (
      <button type="button" className="ke-chp-add" onClick={onEdit} data-testid="charge-play-add">
        <style>{CSS}</style>
        Add {[!v.specs.batteryKwh && !v.specs.usableKwh && 'battery size', !kwh100 && 'energy use'].filter(Boolean).join(' and ')} to see how far a charge takes you
      </button>
    )
  const km = (full.value.km * pct) / 100
  const days = v.kmPerWeek ? km / (v.kmPerWeek / 7) : null
  const ac = v.specs.acChargeKw?.value
  const top = ac && pct < 100 ? chargeSession({ batteryKwh: full.value.energyKwh, fromPct: pct, toPct: 100, current: 'AC', chargerKw: ac, carKw: ac, pricePerKwh }) : null
  return (
    <div className="ke-chp" data-testid="charge-play">
      <style>{CSS}</style>
      <div className="ke-chp-top">
        <p><strong>{fmt(km, 0)} km</strong><span>{days != null ? `about ${days < 1.5 ? 'a day' : `${fmt(days, 0)} days`} of your driving` : 'left in the battery'}</span></p>
        <p className="is-end">
          {top?.ok ? (
            <><strong>{hours(top.value.minutes.fast)}</strong><span>or more to fill at {fmt(ac!, 1)} kW{top.value.cost != null ? `, about J$${fmt(top.value.cost, 0)}` : ''}</span></>
          ) : (
            <span>{pct === 100 ? 'Full' : 'Add your home charging speed to see the time to fill'}</span>
          )}
        </p>
      </div>
      <div className="ke-chp-bat" data-low={pct <= 15 || undefined} aria-hidden><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
      <TiltRange value={pct} min={5} max={100} step={1} format={(n) => `${n}% charged`} aria-label="Battery charge" onChange={(e) => setPct(Number(e.target.value))} />
      <p className="ke-chp-note">
        Worked out from your car’s energy use{v.batteryHealthPct != null ? ` and ${v.batteryHealthPct}% battery health` : ''}. A/C, hills and speed bring it down.{pricePerKwh != null ? ' Cost uses the average price on your last bill.' : ''}
      </p>
    </div>
  )
}

const CSS = `
.ke-chp{padding:6px 20px 18px;display:grid;gap:12px}
.ke-chp-top{display:flex;justify-content:space-between;gap:16px;align-items:flex-end}
.ke-chp p{margin:0}
.ke-chp-top p{display:grid;gap:2px;font-size:13px;line-height:1.35;color:var(--ke-dark-text-muted)}
.ke-chp-top strong{font-family:var(--font-display);font-weight:800;font-size:30px;line-height:1;letter-spacing:-.02em;color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-chp-top .is-end{text-align:right;max-width:52%}.ke-chp-top .is-end strong{font-size:22px}
.ke-chp-bat{position:relative;height:16px;border-radius:6px;background:rgb(var(--ke-fg-rgb) / .1);overflow:hidden}
.ke-chp-bat i{position:absolute;inset:0;transform-origin:0 50%;background:var(--ke-green-400)}
.ke-chp-bat[data-low] i{background:var(--ke-warn-text)}
.ke-chp-note{font-size:12px;line-height:1.5;color:var(--ke-dark-text-muted)}
.ke-chp-add{display:block;width:calc(100% - 32px);margin:4px 16px 16px;padding:14px;border-radius:14px;border:1px dashed rgb(var(--ke-fg-rgb) / .3);background:transparent;color:var(--ke-accent-text);font-weight:600;font-size:14px;cursor:pointer}
`
