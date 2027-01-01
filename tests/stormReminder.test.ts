import { describe, it, expect, vi, beforeEach } from 'vitest'

const findMany = vi.fn()
const sendFindUnique = vi.fn()
const sendCreate = vi.fn()
const sendBulkEmail = vi.fn()
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findMany: (...a: unknown[]) => findMany(...a) },
    automationSend: { findUnique: (...a: unknown[]) => sendFindUnique(...a), create: (...a: unknown[]) => sendCreate(...a) },
  },
}))
vi.mock('@/lib/email', () => ({ sendBulkEmail: (...a: unknown[]) => sendBulkEmail(...a), wrapEmailHtml: (t: string, b: string) => `${t}|${b}` }))
vi.mock('@/lib/suppression', () => ({ filterSuppressed: async (e: string[]) => e.filter((x) => !x.startsWith('stop')) }))

import { stormReminderSeason, runStormSeasonReminder } from '@/lib/lifecycleAutomations'
import { NOTIFICATION_PREF_DEFS, resolveNotificationPrefs } from '@/lib/notificationPrefs'

describe('hurricane-season reminder (audit §26.1)', () => {
  beforeEach(() => {
    findMany.mockReset()
    sendFindUnique.mockReset().mockResolvedValue(null)
    sendCreate.mockReset().mockResolvedValue({})
    sendBulkEmail.mockReset().mockResolvedValue(1)
  })

  it('is opt-in: off by default', () => {
    expect(NOTIFICATION_PREF_DEFS.find((d) => d.key === 'storm_season')?.defaultOn).toBe(false)
    expect(resolveNotificationPrefs(null).storm_season).toBe(false)
    expect(resolveNotificationPrefs({ storm_season: true }).storm_season).toBe(true)
  })

  it('sends only from 20 to 31 May, Jamaica time', () => {
    expect(stormReminderSeason(new Date('2027-05-19T12:00:00Z'))).toBeNull()
    expect(stormReminderSeason(new Date('2027-05-20T05:00:00Z'))).toBe(2027) // 00:00 in Kingston
    expect(stormReminderSeason(new Date('2027-05-20T04:59:00Z'))).toBeNull() // still the 19th in Kingston
    expect(stormReminderSeason(new Date('2027-06-01T04:00:00Z'))).toBe(2027) // 23:00 on 31 May in Kingston
    expect(stormReminderSeason(new Date('2027-06-01T05:00:00Z'))).toBeNull()
  })

  it('does nothing outside the window', async () => {
    expect(await runStormSeasonReminder(new Date('2027-03-01T12:00:00Z'))).toEqual({ sent: 0, season: null })
    expect(findMany).not.toHaveBeenCalled()
  })

  it('emails opted-in, verified customers once a season, skipping unsubscribed addresses', async () => {
    findMany.mockResolvedValue([
      { id: 'u1', email: 'ann@example.com', name: 'Ann' },
      { id: 'u2', email: 'stop@example.com', name: 'Bo' },
      { id: 'u3', email: 'cy@example.com', name: null },
    ])
    sendFindUnique.mockImplementation(async ({ where }: { where: { key: string } }) => (where.key === 'storm-season:2027:u3' ? { id: 'x' } : null))
    const r = await runStormSeasonReminder(new Date('2027-05-25T15:00:00Z'))
    expect(r).toEqual({ sent: 1, season: 2027 })
    expect(findMany.mock.calls[0][0].where).toMatchObject({ role: 'USER', emailVerified: { not: null }, deletedAt: null, notificationPrefs: { path: ['storm_season'], equals: true } })
    expect(sendBulkEmail).toHaveBeenCalledTimes(1)
    expect(sendBulkEmail.mock.calls[0][0]).toEqual(['ann@example.com'])
    expect(sendBulkEmail.mock.calls[0][2]).toContain('/storm-ready')
    expect(sendCreate).toHaveBeenCalledWith({ data: { key: 'storm-season:2027:u1', email: 'ann@example.com' } })
  })
})
