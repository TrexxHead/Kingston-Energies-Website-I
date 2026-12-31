import { describe, expect, it } from 'vitest'
import { appBills, linkAppBills, preferBills, type AppRow } from '@/lib/bills/appList'
import { analyseBills } from '@/lib/energy/engine/billHistory'
import { billFigures, toBillInput, type BillFigures } from '@/lib/bills/savedBill'

const row = (day: number, month: number, year: number | null, kwh: number | null = 500, amount: number | null = 30000): AppRow => ({ day, month, year, kwh, amount })

describe('months from the JPS app', () => {
  it('works missing years out from the order, across New Year', () => {
    const r = appBills([row(27, 1, null), row(26, 12, null), row(26, 11, null)], '2026-12-31')
    expect(r.bills.map((b) => b.billedOn)).toEqual(['2026-01-27', '2025-12-26', '2025-11-26'])
    expect(r.checks[0]).toMatch(/check the dates/)
  })
  it('one visible year pins the rest', () => {
    const r = appBills([row(27, 1, null), row(26, 12, 2024), row(26, 11, null)], '2026-12-31')
    expect(r.bills.map((b) => b.billedOn)).toEqual(['2025-01-27', '2024-12-26', '2024-11-26'])
  })
  it('leaves out rows it can’t date or read, never fills them in, and keeps a cut-off amount empty', () => {
    const r = appBills([row(26, 9, 2026, null), row(31, 2, 2026), row(26, 8, 2026, 500, null), row(26, 9, 2027)], '2026-12-31')
    expect(r.bills).toEqual([{ billedOn: '2026-08-26', kwh: 500, amount: null, yearWorkedOut: false }])
    expect(r.checks.join()).toMatch(/3 rows/)
  })
  it('starts each month at the bill before it, drops repeats and never bridges a missing month', () => {
    const a = [{ billedOn: '2026-09-26', kwh: 1 }, { billedOn: '2026-08-27', kwh: 2 }]
    const b = [{ billedOn: '2026-08-27', kwh: 2 }, { billedOn: '2026-05-27', kwh: 3 }]
    const l = linkAppBills([...a, ...b])
    expect(l.get(a[0])).toEqual({ start: '2026-08-27', repeat: false })
    expect(l.get(a[1])!.start).toBeNull()
    expect(l.get(b[0])!.repeat).toBe(true)
    expect(l.get(b[1])!.start).toBeNull()
  })
  const fig = (s: string, e: string, source: 'bill' | 'app'): BillFigures => billFigures.parse({ periodStart: s, periodEnd: e, kwh: 500, readingType: 'unknown', currentCharges: 30000, source })
  it('a real bill replaces the app’s line for the same month only', () => {
    const list = [fig('2026-07-27', '2026-08-26', 'app'), fig('2026-08-26', '2026-09-26', 'app'), fig('2026-08-18', '2026-09-17', 'bill')]
    expect(preferBills(list)).toEqual([list[0], list[2]])
    const r = analyseBills(preferBills(list).map(toBillInput))
    expect(r.ok && r.value.fromApp).toBe(1)
    expect(r.ok && [r.value.gaps.length, r.value.overlaps.length]).toEqual([0, 0])
    expect(r.ok && r.warnings.join()).toMatch(/JPS app/)
  })
})
