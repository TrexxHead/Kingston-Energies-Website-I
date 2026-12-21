import { describe, it, expect, vi, beforeEach } from 'vitest'

const findUnique = vi.fn()
const updateMany = vi.fn()
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: (...a: unknown[]) => findUnique(...a) }, order: { updateMany: (...a: unknown[]) => updateMany(...a) } } }))

/** KE-021: guest orders move onto the account that signs in with the same verified e-mail — moved, never copied. */
describe('claimGuestOrders (KE-021)', () => {
  beforeEach(() => {
    findUnique.mockReset()
    updateMany.mockReset().mockResolvedValue({ count: 2 })
  })

  it('re-assigns guest orders with the same e-mail to a verified customer', async () => {
    findUnique.mockResolvedValue({ email: 'Ann@Example.com', emailVerified: new Date(), role: 'USER', deletedAt: null })
    const { claimGuestOrders } = await import('@/lib/guestClaim.server')
    expect(await claimGuestOrders('u1')).toBe(2)
    expect(updateMany).toHaveBeenCalledWith({ where: { userId: null, email: { equals: 'Ann@Example.com', mode: 'insensitive' } }, data: { userId: 'u1' } })
  })

  it('claims nothing for an unverified e-mail or a staff account', async () => {
    const { claimGuestOrders } = await import('@/lib/guestClaim.server')
    findUnique.mockResolvedValue({ email: 'a@b.c', emailVerified: null, role: 'USER', deletedAt: null })
    expect(await claimGuestOrders('u1')).toBe(0)
    findUnique.mockResolvedValue({ email: 'a@b.c', emailVerified: new Date(), role: 'ADMIN', deletedAt: null })
    expect(await claimGuestOrders('u1')).toBe(0)
    expect(updateMany).not.toHaveBeenCalled()
  })
})
