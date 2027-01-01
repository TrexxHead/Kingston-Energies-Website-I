import { describe, expect, it } from 'vitest'
import { reliability } from '@/lib/energy/reliability'

describe('calculator reliability (audit §23.4)', () => {
  it('is solid only when nothing is assumed and nothing is flagged', () => {
    const r = reliability([
      { label: 'Kilometres a week', source: 'entered' },
      { label: 'Petrol price', source: 'reference' },
    ])
    expect(r.level).toBe('solid')
    expect(r.headline).toMatch(/approved published prices/)
    expect(r.entered).toEqual(['Kilometres a week'])
    expect(r.reference).toEqual(['Petrol price'])
  })

  it('drops to an estimate with one assumed figure, and names it', () => {
    const r = reliability([
      { label: 'Kilometres a week', source: 'assumed' },
      { label: 'Petrol price', source: 'entered' },
    ])
    expect(r.level).toBe('estimate')
    expect(r.headline).toContain('kilometres a week')
  })

  it('drops to an estimate when warnings are raised even with no assumptions', () => {
    expect(reliability([{ label: 'Lift', source: 'entered' }], 1).level).toBe('estimate')
  })

  it('is a rough guide with two or more assumed figures', () => {
    const r = reliability([
      { label: 'A', source: 'assumed' },
      { label: 'B', source: 'assumed' },
    ])
    expect(r.level).toBe('rough')
    expect(r.headline).toMatch(/^2 figures are assumed/)
  })
})
