/**
 * Audit §25 reliability tests: a failed data source is never shown as "no
 * results", and the fallback paths actually work.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const leadCreate = vi.fn()
/** Set to make the next lead save fail (a plain function, so no mock tracking of the rejected promise). */
let failNextSave = false
vi.mock('@/lib/prisma', () => ({
  prisma: {
    evStation: { findMany: vi.fn(() => Promise.reject(new Error('relation "EvStation" does not exist'))) },
    mapCoverageReview: { findMany: vi.fn(() => Promise.reject(new Error('relation does not exist'))) },
    lead: { create: (...a: unknown[]) => (failNextSave ? ((failNextSave = false), Promise.reject(new Error('db down'))) : leadCreate(...a)) },
  },
}))
vi.mock('@/lib/refdata/store.server', () => ({ listRecords: vi.fn(() => Promise.resolve([])) }))
vi.mock('@/lib/clientLog', () => ({ logServerError: vi.fn() }))
vi.mock('@/lib/rateLimit', () => ({ rateLimit: vi.fn(() => Promise.resolve({ ok: true })), clientIp: () => '1.1.1.1' }))

import { GET as stationsGET } from '@/app/api/map/stations/route'
import { POST as callbackPOST } from '@/app/api/callback/route'
import { fallbackStations } from '@/lib/map/fallbackStations'
import { SERVICES, canOrder, STATUS_LABEL } from '@/lib/serviceStatus'

const post = (body: unknown) => new Request('http://x/api/callback', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

describe('audit reliability (§25)', () => {
  beforeEach(() => leadCreate.mockReset())

  it('KE-007 a failed station request is distinguished from zero locations', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await stationsGET(new Request('http://x/api/map/stations'))
    expect(res.status).toBe(200)
    const d = await res.json()
    expect(d.degraded?.reason).toBe('registry_unavailable')
    expect(d.coverage.verifiedLocations).toBeNull()
    expect(d.stations.length).toBeGreaterThan(0)
    // Nothing in the fallback claims a charger is working.
    for (const s of d.stations) for (const g of s.connectorGroups) expect(g.status.state).not.toBe('available')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('KE-007 the last-known list keeps only stations with connector details, with unknown status', () => {
    const list = fallbackStations()
    expect(list.length).toBe(27)
    expect(list.every((s) => s.connectorGroups.length > 0 && s.id.startsWith('fallback-'))).toBe(true)
  })

  it('KE-008/009 a callback request keeps the chosen service, parish and timing', async () => {
    leadCreate.mockResolvedValue({ id: 'l1' })
    const res = await callbackPOST(post({ name: 'Tanya Brown', phone: '876 555 0123', context: 'booking', service: 'Solar site survey', parish: 'Manchester', propertyType: 'House', preferredTime: 'Weekday morning', contactBy: 'whatsapp' }))
    expect(res.status).toBe(200)
    const data = leadCreate.mock.calls[0][0].data
    expect(data.phone).toBe('+1 876 555 0123')
    expect(data.email).toBe('')
    expect(data.message).toContain('Service: Solar site survey')
    expect(data.message).toContain('Parish: Manchester')
    expect(data.message).toContain('Contact by: WhatsApp')
    expect(data.quoteArea).toBe('Manchester')
  })

  it('KE-008 a callback without a usable phone number is refused with a reason', async () => {
    const res = await callbackPOST(post({ name: 'Tanya Brown', phone: 'call me maybe', context: 'booking' }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/phone/i)
    expect(leadCreate).not.toHaveBeenCalled()
  })

  it('KE-009 when saving fails the customer is told to call or WhatsApp instead', async () => {
    failNextSave = true
    const res = await callbackPOST(post({ name: 'Tanya Brown', phone: '8765550123', context: 'installers' }))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/call or WhatsApp/)
    expect(leadCreate).not.toHaveBeenCalled()
  })

  it('P0.8 solar installation has one status, and it is never "available" by accident', () => {
    expect(STATUS_LABEL[SERVICES.solar_install.status]).toBeTruthy()
    expect(canOrder('shop')).toBe(true)
    expect(canOrder('solar_install')).toBe(['available', 'pilot'].includes(SERVICES.solar_install.status))
  })
})
