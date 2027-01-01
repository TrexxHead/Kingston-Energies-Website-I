import { describe, expect, it } from 'vitest'
import { availableDays, dateAllowed, EMPTY_SERVICES_CONFIG } from '@/lib/bookings/config'
import { addBusinessDays } from '@/lib/delivery'
import { jamaicaHolidays } from '@/lib/holidays'

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

describe('Jamaican public holidays', () => {
  it('2026: fixed, Easter-based and Heroes Day', () => {
    const h = jamaicaHolidays(2026)
    for (const d of ['2026-01-01', '2026-02-18', '2026-04-03', '2026-04-06', '2026-08-06', '2026-10-19', '2026-12-25', '2026-12-26']) expect(h.has(d), d).toBe(true)
    expect(h.has('2026-05-25')).toBe(true) // 23 May 2026 is a Saturday
    expect(h.has('2026-12-24')).toBe(false)
  })
  it('a Sunday Christmas is kept on the 27th', () => {
    expect(jamaicaHolidays(2022).has('2022-12-27')).toBe(true)
  })
  it('delivery never lands on Christmas or a weekend', () => {
    expect(day(addBusinessDays(new Date(2026, 11, 23), 1))).toBe('2026-12-24')
    expect(day(addBusinessDays(new Date(2026, 11, 23), 2))).toBe('2026-12-28')
  })
  it('bookings skip holidays', () => {
    const cfg = { ...EMPTY_SERVICES_CONFIG, capacity: { morning: 1, afternoon: 1 }, closedWeekdays: [0], horizonDays: 12 }
    const dates = availableDays(cfg, new Map(), '2026-12-23').map((d) => d.date)
    expect(dates).toContain('2026-12-24')
    for (const d of ['2026-12-25', '2026-12-26', '2027-01-01']) expect(dates).not.toContain(d)
    expect(dateAllowed(cfg, '2026-12-25', 'morning', '2026-12-23')).toBe(false)
  })
})
