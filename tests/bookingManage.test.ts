import { describe, it, expect } from 'vitest'
import { manageBlock, bookingIcs, newManageToken, MANAGE_TOKEN_RE, tomorrowIn } from '@/lib/bookings/manage'
import { splitList, availabilityCurrent, installerInputSchema } from '@/lib/installers'

describe('booking self-service (audit §21.4)', () => {
  it('makes unguessable tokens the route accepts', () => {
    const a = newManageToken()
    expect(a).toMatch(MANAGE_TOKEN_RE)
    expect(newManageToken()).not.toBe(a)
    expect(MANAGE_TOKEN_RE.test('../../etc')).toBe(false)
  })

  it('closes online changes the day before, and for finished bookings', () => {
    expect(manageBlock({ status: 'requested', date: '2026-12-20' }, '2026-12-18')).toBeNull()
    expect(manageBlock({ status: 'confirmed', date: '2026-12-19' }, '2026-12-18')).toBeNull()
    expect(manageBlock({ status: 'confirmed', date: '2026-12-18' }, '2026-12-18')).toBe('too_late')
    expect(manageBlock({ status: 'cancelled', date: '2026-12-30' }, '2026-12-18')).toBe('cancelled')
    expect(manageBlock({ status: 'completed', date: '2026-12-01' }, '2026-12-18')).toBe('completed')
  })

  it('writes a calendar event in the booked window with two reminders', () => {
    const ics = bookingIcs({ bookingNo: 'BK-ABC123', serviceName: 'Solar site survey, roof', date: '2026-12-22', window: 'morning', address: '1 Hope Rd; Kingston' }, 'https://x/book/manage/t')
    expect(ics).toContain('DTSTART:20261222T130000Z') // 8 am Jamaica
    expect(ics).toContain('DTEND:20261222T170000Z') // noon
    expect(ics).toContain('SUMMARY:Solar site survey\\, roof (Kingston Energies)')
    expect(ics).toContain('LOCATION:1 Hope Rd\\; Kingston')
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2)
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('TRIGGER:-PT2H')
    expect(ics.split('\r\n').length).toBeGreaterThan(10)
    const pm = bookingIcs({ bookingNo: 'BK-1', serviceName: 'X', date: '2026-12-22', window: 'afternoon' })
    expect(pm).toContain('DTSTART:20261222T170000Z')
    expect(pm).toContain('DTEND:20261222T220000Z')
    expect(pm).not.toContain('LOCATION')
  })

  it('finds tomorrow across month and year ends', () => {
    expect(tomorrowIn('2026-12-31')).toBe('2027-01-01')
    expect(tomorrowIn('2027-02-28')).toBe('2027-03-01')
  })
})

describe('installer profile (audit §21.1)', () => {
  it('splits typed lists, keeping commas inside qualifications when asked', () => {
    expect(splitList('Off-grid, Commercial\nOff-grid ,  ')).toEqual(['Off-grid', 'Commercial'])
    expect(splitList('Certificate in PV, 2019\nNABCEP PV Associate', false)).toEqual(['Certificate in PV, 2019', 'NABCEP PV Associate'])
  })

  it('treats availability as current only for 60 days after staff confirm it', () => {
    const now = new Date('2026-12-18T12:00:00Z')
    expect(availabilityCurrent(null, now)).toBe(false)
    expect(availabilityCurrent(new Date('2026-11-01T12:00:00Z'), now)).toBe(true)
    expect(availabilityCurrent(new Date('2026-10-01T12:00:00Z'), now)).toBe(false)
  })

  it('accepts the new profile fields and rejects a bad portfolio link', () => {
    const base = { name: 'A Person', parishes: ['kingston'], services: ['Solar PV'] }
    expect(installerInputSchema.safeParse({ ...base, qualifications: ['X'], specialisms: ['Y'], portfolioUrl: 'https://example.com/work', availability: 'From Feb' }).success).toBe(true)
    expect(installerInputSchema.safeParse({ ...base, portfolioUrl: 'not a link' }).success).toBe(false)
    expect(installerInputSchema.parse({ ...base, portfolioUrl: '' }).portfolioUrl).toBeNull()
  })
})
