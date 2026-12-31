'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { fmt } from '@/app/my-energy/_components/ui'
import { drivingEnergy } from '@/lib/energy/engine/ev'
import { usableRange } from '@/lib/energy/engine/evRange'
import { weeklyToYearly } from '@/lib/energy/engine/units'
import { useBills } from '@/lib/bills/useBills'
import { useActiveRecord } from '@/lib/refdata/useRefData'
import { loadSavedEstimates } from '@/lib/solar/report'
import { stationFit } from '@/lib/vehicles/connectors'
import type { Vehicle } from '@/lib/vehicles/vehicle'

/**
 * EV ownership at a glance (audit §16.3): charging a month, cost per km,
 * savings vs petrol, usable range, compatible chargers in our registry and
 * how a saved solar estimate compares. Every figure says where it came
 * from; what we don't have stays "Add …", never a typical number.
 */

/** Figures we can't show yet are listed together instead of filling the page with dashes. */
const missing = (value: string) => value === '—' || value.startsWith('Add ')

export default function EvOwnerDashboard({ v }: { v: Vehicle }) {
  const { bills } = useBills()
  const bill = bills.filter((b) => b.kwh > 0 && b.currentCharges > 0).pop() ?? null
  const [solarMonthly, setSolarMonthly] = useState<number | null>(null)
  const [fits, setFits] = useState<{ yes: number; check: number } | null>(null)
  const fuelState = useActiveRecord('fuel_price', 'pump_average')
  const fuel = fuelState.record
  const [fitsFailed, setFitsFailed] = useState(false)

  useEffect(() => {
    const est = loadSavedEstimates()[0]
    if (est?.production) setSolarMonthly(est.production.base / 12)
  }, [])
  useEffect(() => {
    if (!v.acInlet && !v.dcInlet) return setFits(null)
    setFitsFailed(false)
    fetch('/api/map/stations')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.stations) return setFitsFailed(true)
        let yes = 0
        let check = 0
        for (const s of d.stations as { closed?: boolean; connectorGroups: { connectorType: string }[] }[]) {
          if (s.closed) continue
          const f = stationFit(v, s.connectorGroups.map((g) => g.connectorType))
          if (f === 'yes') yes++
          else if (f === 'check') check++
        }
        setFits({ yes, check })
      })
      .catch(() => {
        setFits(null)
        setFitsFailed(true)
      })
  }, [v.acInlet, v.dcInlet]) // eslint-disable-line react-hooks/exhaustive-deps

  const kwh100 = v.specs.kwhPer100km?.value
  const homeShare = v.homeCharging === 'none' ? 0 : 1
  const energy = v.kmPerWeek && kwh100 ? drivingEnergy({ kmPerYear: weeklyToYearly(v.kmPerWeek), evKwhPer100km: kwh100, homeShare }) : null
  const monthlyKwh = energy?.ok ? energy.value.homeWall.perMonth + energy.value.publicWall.perMonth : null
  const price = bill ? bill.currentCharges / bill.kwh : null
  const monthlyCost = monthlyKwh != null && price != null && homeShare === 1 ? monthlyKwh * price : null
  const kmMonth = v.kmPerWeek ? weeklyToYearly(v.kmPerWeek) / 12 : null
  const grade = fuel && fuel.data.basis === 'pump_average' ? fuel.data.grades[0] : null
  const petrolMonthly = kmMonth && v.comparePetrolLPer100km && grade ? (kmMonth / 100) * v.comparePetrolLPer100km * grade.pricePerLitre : null
  const range = kwh100 ? usableRange({ usableKwh: v.specs.usableKwh?.value, nominalKwh: v.specs.batteryKwh?.value, healthPct: v.batteryHealthPct, reservePct: v.reservePct, kwhPer100km: kwh100 }) : null

  const tiles: { k: string; v: string; note: string; href?: string; id: string }[] = [
    {
      id: 'charging',
      k: 'Charging a month',
      v: monthlyKwh != null ? `${fmt(monthlyKwh, 0)} kWh${monthlyCost != null ? ` · J$${fmt(monthlyCost, 0)}` : ''}` : 'Add km a week and energy use',
      note:
        monthlyKwh == null
          ? 'Edit details to add them.'
          : homeShare === 0
            ? 'You charge away from home — price it on EV vs petrol with the operator’s rate.'
            : price != null
              ? `At the average price on your last bill (J$${fmt(price, 2)}/kWh incl. fixed charges, so the added cost is a little lower).${v.homeCharging ? '' : ' Assumes you charge at home — set it under Edit details.'}`
              : `Add a bill in the Bill Explainer to price it.${v.homeCharging ? '' : ' Assumes you charge at home.'}`,
    },
    {
      id: 'per-km',
      k: 'Cost per km',
      v: monthlyCost != null && kmMonth ? `J$${fmt(monthlyCost / kmMonth, 2)}` : '—',
      note: monthlyCost != null ? 'Home charging, including charging losses.' : 'Needs the monthly charging cost.',
    },
    {
      id: 'vs-petrol',
      k: 'Saving vs petrol',
      v: petrolMonthly != null && monthlyCost != null ? `J$${fmt(petrolMonthly - monthlyCost, 0)} a month` : '—',
      note:
        petrolMonthly != null && grade
          ? `Against a ${v.comparePetrolLPer100km} L/100 km car at J$${fmt(grade.pricePerLitre, 2)}/L (${grade.grade}, average pump price). Energy only.`
          : !v.comparePetrolLPer100km
            ? 'Add the petrol car it replaced (L/100 km) under Edit details.'
            : fuelState.failed
              ? 'Pump prices didn’t load just now — compare on EV vs petrol with your own price.'
              : fuelState.status === 'loading'
                ? 'Loading pump prices…'
                : 'No approved pump price yet — compare on EV vs petrol with your own price.',
      href: '/ev-costs',
    },
    {
      id: 'range',
      k: 'Usable range',
      v: range?.ok ? `about ${fmt(range.value.km, 0)} km` : '—',
      note: range?.ok ? [range.value.capacityBasis === 'usable' ? 'Usable capacity' : 'Nominal size', v.batteryHealthPct != null ? `${v.batteryHealthPct}% health` : 'health not entered', v.reservePct ? `${v.reservePct}% reserve kept` : null].filter(Boolean).join(' · ') : range && !range.ok ? range.message : 'Add energy use and battery size.',
    },
    {
      id: 'chargers',
      k: 'Chargers that fit',
      v: fits ? `${fits.yes} fit${fits.check ? ` · ${fits.check} to check` : ''}` : v.acInlet || v.dcInlet ? (fitsFailed ? 'Couldn’t load' : 'Loading…') : 'Add your charging ports',
      note: fitsFailed && !fits ? 'The charger list didn’t load just now — open the map to try again.' : 'In our registry of verified locations — not a complete list of every charger.',
      href: '/energy-map?fits=1',
    },
    {
      id: 'solar',
      k: 'Solar share',
      v:
        solarMonthly != null && monthlyKwh != null
          ? monthlyKwh > solarMonthly
            ? 'More than it makes'
            : `${fmt((monthlyKwh / solarMonthly) * 100, 0)}% of its output`
          : '—',
      note:
        solarMonthly != null && monthlyKwh != null
          ? `Charging needs ${fmt(monthlyKwh, 0)} kWh a month; your saved solar estimate makes about ${fmt(solarMonthly, 0)}. Charging at midday is what lets the car use it.`
          : 'Save a rooftop estimate to see how much of its output the car would need.',
      href: '/solar',
    },
  ]

  return (
    <div className="ke-gar-dash" data-testid="ev-dashboard">
      <h3>Your EV in numbers</h3>
      <div className="ke-gar-dash__grid">
        {tiles.filter((t) => !missing(t.v)).map((t) => (
          <div key={t.id} data-testid={`evd-${t.id}`}>
            <span>{t.k}</span>
            <strong>{t.v}</strong>
            <small>
              {t.note}
              {t.href && (
                <>
                  {' '}
                  <Link href={t.href}>More →</Link>
                </>
              )}
            </small>
          </div>
        ))}
      </div>
      {tiles.some((t) => missing(t.v)) && (
        <details className="ke-gar-todo">
          <summary>{tiles.filter((t) => missing(t.v)).length} more to unlock</summary>
          <ul>
            {tiles.filter((t) => missing(t.v)).map((t) => (
              <li key={t.id} data-testid={`evd-${t.id}`}>
                <strong>{t.k}</strong> {t.note} {t.href && <Link href={t.href}>Open</Link>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {v.powertrain === 'phev' && <p className="ke-gar-fine">Plug-in hybrid: these figures assume your weekly driving is all on electricity.</p>}
    </div>
  )
}

/** The same idea for a hybrid that doesn't plug in: what its petrol costs. */
export function HybridNumbers({ v }: { v: Vehicle }) {
  const fuel = useActiveRecord('fuel_price', 'pump_average').record
  const grade = fuel && fuel.data.basis === 'pump_average' ? fuel.data.grades[0] : null
  const l100 = v.specs.litresPer100km?.value
  const litres = l100 && v.kmPerWeek ? (weeklyToYearly(v.kmPerWeek) / 12 / 100) * l100 : null
  if (!l100 || litres == null) return <p className="ke-gar-fine">Add petrol use and km a week under Edit details to see what it costs to run.</p>
  return (
    <div className="ke-gar-dash" data-testid="hybrid-numbers">
      <h3>Your hybrid in numbers</h3>
      <div className="ke-gar-dash__grid">
        <div><span>Petrol a month</span><strong>{fmt(litres, 0)} litres{grade ? ` · J$${fmt(litres * grade.pricePerLitre, 0)}` : ''}</strong><small>{grade ? `At J$${fmt(grade.pricePerLitre, 2)}/L (${grade.grade}, average pump price).` : 'No approved pump price yet, so no cost shown.'}</small></div>
        {grade && <div><span>Cost per km</span><strong>J${fmt((l100 / 100) * grade.pricePerLitre, 2)}</strong><small>Petrol only.</small></div>}
      </div>
    </div>
  )
}
