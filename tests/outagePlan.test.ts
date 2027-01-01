import { describe, it, expect } from 'vitest'
import { backupEstimate, quickDevices } from '@/lib/storm/backup'
import { outageChecks, outageEnergyWh, priorityPlan, suggestPriority, looksMedical } from '@/lib/energy/engine/outage'

const rows = (xs: [string, number, number, boolean?][]) => quickDevices(xs.map(([name, watts, hoursPerDay, motor], i) => ({ id: `d${i}`, name, watts, hoursPerDay, quantity: 1, motor: !!motor })))

function run(devs: ReturnType<typeof rows>, cap: number, hours: number, cont?: number, reserve = 0.1) {
  const r = backupEstimate(devs, { capacityWh: cap, capacityBasis: 'usable_dc', outputPath: 'ac', continuousWatts: cont, reserveFraction: reserve })
  if (!r.ok) throw new Error(r.message)
  return { r, c: outageChecks({ devices: devs, totals: r.value.totals, deliverableWh: r.value.runtime.deliverableWh, reserveFraction: reserve, hours, continuous: r.value.continuous, surge: r.value.surge, continuousWatts: cont }) }
}

describe('outage energy per device', () => {
  it('spreads daily use for long outages and takes the worst case for short ones', () => {
    expect(outageEnergyWh({ low: 1, base: 1, high: 1 }, 100, 48)).toEqual({ low: 2000, base: 2000, high: 2000 })
    // 5 h evening outage of a 100 W light used 5 h a day: spread 208 Wh, worst case all 500 Wh inside the outage
    const e = outageEnergyWh({ low: 0.5, base: 0.5, high: 0.5 }, 100, 5)!
    expect(e.base).toBeCloseTo(104.17, 1)
    expect(e.high).toBe(500)
  })
})

describe('five separate checks (audit §18.1)', () => {
  it('enough energy but too little output is reported separately', () => {
    const devs = rows([['Kettle', 1500, 0.2], ['Lights', 40, 5]])
    const { c } = run(devs, 5000, 24, 1000)
    expect(c.energy.status).toBe('pass')
    expect(c.running.status).toBe('fail')
    expect(c.schedule.status).toBe('fail')
    expect(c.schedule.detail).toMatch(/Kettle/)
    expect(c.tooBig).toEqual(['Kettle'])
    const plan = priorityPlan(run(devs, 5000, 24, 1000).r.value.totals, { d0: 'critical', d1: 'high' }, 24, { low: 4000, base: 4000, high: 4000 }, c.tooBig)
    expect(plan[0].blocked).toEqual(['Kettle'])
    expect(plan[0].fits).toBe('yes')
  })
  it('energy fails and the reserve is said to be dipped into', () => {
    const devs = rows([['Fridge', 150, 12, true], ['Fan', 50, 10]])
    const { c } = run(devs, 1000, 72, 1000)
    expect(c.energy.status).toBe('fail')
    expect(c.reserve.status).toBe('fail')
  })
  it('a tiny reserve is flagged even when the energy is enough', () => {
    const devs = rows([['Lights', 20, 5]])
    const { c } = run(devs, 2000, 12, 500, 0)
    expect(c.energy.status).toBe('pass')
    expect(c.reserve.status).toBe('marginal')
  })
  it('staggering is suggested when together is over the output but each fits', () => {
    const devs = rows([['Fan', 300, 8], ['Laptop', 300, 8]])
    const { c } = run(devs, 5000, 12, 500)
    expect(c.schedule.status).toBe('marginal')
  })
  it('unknown output leaves the schedule unknown, never a pass', () => {
    const devs = rows([['Lights', 20, 5]])
    expect(run(devs, 2000, 12).c.schedule.status).toBe('unknown')
  })
})

describe('priority plan (audit §18.2)', () => {
  it('adds tiers critical → optional and shows where it stops fitting', () => {
    const devs = rows([['Phone', 10, 3], ['Fridge', 150, 12], ['Fan', 50, 10], ['TV', 100, 5]])
    const { r } = run(devs, 1000, 24, 1000)
    const pr = Object.fromEntries(r.value.totals.devices.map((d) => [d.deviceId, suggestPriority(d.name)]))
    const plan = priorityPlan(r.value.totals, pr, 24, r.value.runtime.deliverableWh)
    expect(plan.map((p) => p.priority)).toEqual(['critical', 'high', 'moderate', 'optional'])
    expect(plan[0].fits).toBe('yes')
    expect(plan[plan.length - 1].fits).toBe('no')
    expect(plan[3].cumulativeWh.base).toBeCloseTo(30 + 1800 + 500 + 500, 6)
  })
  it('suggestions and medical prompts come from the name only', () => {
    expect(suggestPriority('Oxygen concentrator')).toBe('critical')
    expect(suggestPriority('Wi-Fi router')).toBe('high')
    expect(suggestPriority('TV')).toBe('optional')
    expect(looksMedical('CPAP machine')).toBe(true)
    expect(looksMedical('Fridge')).toBe(false)
  })
})
