import { describe, it, expect } from 'vitest'
import { followUpIcs } from '@/lib/netBilling/ics'
import { SOURCE_REGISTER, CONTENT_REVIEW, DOCUMENTS } from '@/app/net-billing/_components/steps'
import { tariffDataSchema } from '@/lib/refdata/types'

describe('net billing guide (audit §20.2)', () => {
  it('builds a valid all-day calendar reminder with escaped text', () => {
    const ics = followUpIcs('Apply to JPS; call back', '2026-12-31', 'Ref 123, ask for Ann')
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/)
    expect(ics).toMatch(/DTSTART;VALUE=DATE:20261231/)
    expect(ics).toMatch(/DTEND;VALUE=DATE:20270101/)
    expect(ics).toMatch(/SUMMARY:Net billing: follow up — Apply to JPS\\; call back/)
    expect(ics).toMatch(/Ref 123\\, ask for Ann/)
    expect(ics).toMatch(/BEGIN:VALARM/)
  })
  it('register entries are dated honestly and the review has an owner and cadence', () => {
    for (const r of SOURCE_REGISTER) {
      expect(r.url).toMatch(/^https:\/\//)
      expect(r.published === null || /^\d{4}-\d{2}$/.test(r.published)).toBe(true)
    }
    expect(CONTENT_REVIEW.owner.length).toBeGreaterThan(3)
    expect(CONTENT_REVIEW.everyMonths).toBeGreaterThan(0)
    expect(new Set(DOCUMENTS.map((d) => d.id)).size).toBe(DOCUMENTS.length)
  })
  it('tariff records may carry an export credit, optional', () => {
    const base = { customerClass: 'Rate 10', components: [{ kind: 'per_kwh', label: 'Energy', ratePerKwh: 40 }] }
    expect(tariffDataSchema.safeParse(base).success).toBe(true)
    expect(tariffDataSchema.safeParse({ ...base, exportCreditPerKwh: 12.5 }).success).toBe(true)
    expect(tariffDataSchema.safeParse({ ...base, exportCreditPerKwh: -1 }).success).toBe(false)
  })
})
