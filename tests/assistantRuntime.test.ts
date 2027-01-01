import { describe, it, expect } from 'vitest'
import { runtimeCheck } from '@/lib/assistant/runtimeCheck'

describe('assistant "will it run my fridge" check (audit §22.3)', () => {
  it('asks for specs instead of guessing', () => {
    const r = runtimeCheck({ appliances: [{ name: 'fridge' }] })
    expect(r.ok).toBe(false)
    expect(r.missing.join(' ')).toMatch(/capacity/)
    expect(r.missing.join(' ')).toMatch(/running watts of the fridge/)
    expect(r.missing.join(' ')).toMatch(/continuous AC output/)
    expect(r.hours).toBeUndefined()
  })

  it('runs the engine checks when the figures are given', () => {
    const r = runtimeCheck({ capacityWh: 1000, continuousWatts: 1000, surgeWatts: 2000, appliances: [{ name: 'fridge', watts: 150, startupWatts: 900 }, { name: 'TV', watts: 100 }] })
    expect(r.ok).toBe(true)
    expect(r.simultaneousWatts).toBe(250)
    expect(r.canRunAtOnce?.status).toBe('pass')
    expect(r.canStartMotor?.status).toBe('pass') // 100 + 900 = 1,000 W peak ≤ 2,000 W surge
    expect(r.hours!.low).toBeLessThan(r.hours!.base)
    expect(r.hours!.base).toBeLessThan(r.hours!.high)
    expect(r.hours!.base).toBeGreaterThan(1.5) // ~1000 × 0.85 × 0.85 / 250
    expect(r.hours!.base).toBeLessThan(3.5)
  })

  it('leaves the motor start unknown when a fridge has no start-up figure', () => {
    const r = runtimeCheck({ capacityWh: 1000, continuousWatts: 1000, surgeWatts: 2000, appliances: [{ name: 'Chest freezer', watts: 120 }] })
    expect(r.canStartMotor?.status).toBe('unknown')
  })

  it('fails the output check when the load is too big, and says the hours don’t apply', () => {
    const r = runtimeCheck({ capacityWh: 2000, continuousWatts: 600, appliances: [{ name: 'kettle', watts: 2200 }] })
    expect(r.canRunAtOnce?.status).toBe('fail')
    expect(r.warnings.join(' ')).toMatch(/can’t run these at the same time/)
  })

  it('counts part-time appliances by their running hours', () => {
    const full = runtimeCheck({ capacityWh: 1000, continuousWatts: 1000, appliances: [{ name: 'lamp', watts: 100 }] })
    const half = runtimeCheck({ capacityWh: 1000, continuousWatts: 1000, appliances: [{ name: 'lamp', watts: 100, hoursRunning: 12 }] })
    expect(half.hours!.base).toBeCloseTo(full.hours!.base * 2, 0)
  })
})
