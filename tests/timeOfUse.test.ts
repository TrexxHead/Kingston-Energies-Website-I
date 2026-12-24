import { describe, it, expect } from 'vitest'
import { timeOfUseSplit, MIN_TIME_OF_USE_COVERAGE } from '@/lib/energy/engine'
import { applianceTimeOfUse } from '@/lib/energy/applianceTimeOfUse'
import type { EnergyProfile, ProfileDevice } from '@/lib/energy/profileSchema'

describe('timeOfUseSplit (audit §8.3)', () => {
  it('splits day, evening, night and all-day use', () => {
    const r = timeOfUseSplit([
      { name: 'Pump', kwhPerDay: 2, timeOfUse: 'day' },
      { name: 'A/C', kwhPerDay: 6, timeOfUse: 'night' },
      { name: 'TV', kwhPerDay: 1, timeOfUse: 'evening' },
      { name: 'Fridge', kwhPerDay: 2, timeOfUse: 'all_day' },
    ])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.daytimeKwh).toBeCloseTo(3)
    expect(r.value.afterDarkKwh).toBeCloseTo(8)
    expect(r.value.daytimeShare).toBeCloseTo(3 / 11)
    expect(r.value.coverage).toBe(1)
    expect(r.assumptions.map((a) => a.id)).not.toContain('tou.unknown_follows')
  })

  it('reports appliances without a time and assumes they follow the rest', () => {
    const r = timeOfUseSplit([
      { name: 'A/C', kwhPerDay: 8, timeOfUse: 'night' },
      { name: 'Kettle', kwhPerDay: 2 },
    ])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.daytimeShare).toBe(0)
    expect(r.value.coverage).toBeCloseTo(0.8)
    expect(r.value.unknown).toEqual(['Kettle'])
    expect(r.assumptions.some((a) => a.id === 'tou.unknown_follows' && a.description.includes('Kettle'))).toBe(true)
  })

  it('refuses rather than guessing when too little has a time set', () => {
    const r = timeOfUseSplit([
      { name: 'A/C', kwhPerDay: 5, timeOfUse: 'night' },
      { name: 'Fridge', kwhPerDay: 3 },
      { name: 'Pump', kwhPerDay: 3 },
    ])
    expect(5 / 11).toBeLessThan(MIN_TIME_OF_USE_COVERAGE)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.message).toContain('45%')
    expect(r.message).toContain('Fridge')
  })

  it('refuses with no times or no energy', () => {
    expect(timeOfUseSplit([]).ok).toBe(false)
    expect(timeOfUseSplit([{ name: 'Fan', kwhPerDay: 1 }]).ok).toBe(false)
    expect(timeOfUseSplit([{ name: 'Fan', kwhPerDay: 0, timeOfUse: 'day' }]).ok).toBe(false)
  })
})

describe('applianceTimeOfUse', () => {
  const dev = (id: string, name: string, watts: number, hours: number, tou?: 'day' | 'night' | 'all_day'): ProfileDevice => ({
    clientId: id,
    name,
    category: 'other',
    quantity: 1,
    load: { kind: 'steady', watts: { value: watts, basis: 'manufacturer' }, hoursPerDay: { value: hours, basis: 'customer_entered' }, meta: tou ? { timeOfUse: tou } : undefined },
    motorLoad: false,
  })
  const profile = (devices: ProfileDevice[]) =>
    ({ version: 1, properties: [{ clientId: 'p1', name: 'Home', devices, scenarios: [] }] }) as unknown as EnergyProfile

  it('reads the saved appliances and their daily energy', () => {
    const r = applianceTimeOfUse(profile([dev('a', 'A/C', 1000, 8, 'night'), dev('b', 'Pump', 500, 4, 'day')]))
    expect(r?.property).toBe('Home')
    expect(r?.split.ok).toBe(true)
    if (!r?.split.ok) return
    expect(r.split.value.daytimeKwh).toBeCloseTo(2)
    expect(r.split.value.afterDarkKwh).toBeCloseTo(8)
    expect(Math.round(r.split.value.afterDarkShare * 100)).toBe(80)
  })

  it('is null without appliances', () => {
    expect(applianceTimeOfUse(null)).toBeNull()
    expect(applianceTimeOfUse(profile([]))).toBeNull()
  })
})
