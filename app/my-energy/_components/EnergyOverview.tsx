'use client'

import Link from 'next/link'
import { Car, ArrowRight, PlugZap } from 'lucide-react'
import { h2, fmt } from './ui'
import type { EnergyProfile } from '@/lib/energy/profileSchema'
import { POWERTRAIN_LABEL, plugsIn, primaryVehicle, vehicleName } from '@/lib/vehicles/vehicle'

import VehicleIllustration from '@/components/garage/VehicleIllustration'

/**
 * Your car, and the one step it still needs. Bills, home, solar and storm
 * readiness live in the overview above it.
 */
export default function EnergyOverview({ profile }: { profile: EnergyProfile }) {
  const car = primaryVehicle(profile.vehicles)

  const next: { href: string; text: string; Icon: typeof Car }[] = []
  if (!car) next.push({ href: '/garage', text: 'Add your EV or hybrid to My Garage', Icon: Car })
  if (car && plugsIn(car.powertrain) && car.homeCharging !== 'level2') next.push({ href: '/home-charging', text: 'See if you need a home charger', Icon: PlugZap })

  return (
    <section className="ke-ov" aria-labelledby="ov-title">
      <style>{CSS}</style>
      <h2 id="ov-title" style={{ ...h2, fontSize: 18 }}>Your car</h2>
      <div className="ke-ov-grid">
        <Tile href="/garage" Icon={Car} title="My Garage" testId="ov-car">
          {car ? (
            <>
              <div className="ke-ov-car">
                <VehicleIllustration bodyStyle={car.bodyStyle} colour={car.colour} powertrain={car.powertrain} make={car.make} model={car.model} year={car.year} look={car.look} height={150} />
              </div>
              <strong>{vehicleName(car)}</strong>
              <span>
                {POWERTRAIN_LABEL[car.powertrain]}
                {car.specs.rangeKm ? ` · ${fmt(car.specs.rangeKm.value, 0)} km range` : ''}
              </span>
            </>
          ) : (
            <span>Add your car once — the map, cost calculator, trip planner and solar estimator use it.</span>
          )}
        </Tile>
      </div>
      {next.length > 0 && (
        <div className="ke-ov-next">
          <ul>
            {next.slice(0, 3).map((n) => (
              <li key={n.href}>
                <Link href={n.href}>
                  <n.Icon size={15} aria-hidden /> {n.text} <ArrowRight size={14} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function Tile({ href, Icon, title, children, testId }: { href: string; Icon: typeof Car; title: string; children: React.ReactNode; testId: string }) {
  return (
    <Link href={href} className="ke-ov-tile" data-testid={testId}>
      <span className="ke-ov-head">
        <Icon size={16} aria-hidden /> {title}
      </span>
      {children}
    </Link>
  )
}

const CSS = `
.ke-ov{display:grid;gap:14px}
.ke-ov-grid{display:grid;grid-template-columns:minmax(0,320px);gap:12px}
.ke-ov-tile{display:grid;gap:4px;align-content:start;padding:16px;border-radius:18px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline);text-decoration:none;color:var(--ke-dark-text-muted);font-size:13px;line-height:1.45;transition:border-color .15s}
.ke-ov-tile:hover{border-color:var(--ke-green-400)}
.ke-ov a.ke-ov-tile,.ke-ov a.ke-ov-tile>span:not(.ke-ov-head){color:var(--ke-dark-text-muted)}
.ke-ov-tile strong{color:var(--ke-ink-strong);font-size:16px;font-family:var(--font-display)}
.ke-ov-head{display:flex;align-items:center;gap:6px;color:var(--ke-accent-text);font-weight:600;font-size:12.5px;margin-bottom:4px}
.ke-ov-car{margin:-6px -8px 0;border-radius:12px;background:radial-gradient(100% 80% at 50% 100%,rgba(62,207,142,.12),transparent 60%)}
.ke-ov-next{display:grid;gap:6px}
.ke-ov-next ul{list-style:none;margin:0;padding:0;display:flex;gap:8px;flex-wrap:wrap}
.ke-ov-next a{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;border:1px solid rgba(62,207,142,.3);color:var(--ke-accent-text);text-decoration:none;font-size:13.5px;font-weight:600}
`
