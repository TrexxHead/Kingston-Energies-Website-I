import { prisma } from '@/lib/prisma'

/**
 * A guest who checked out and later signs in with the same verified e-mail
 * gets those orders on their account (audit KE-021: guest → account without
 * duplicates). Orders are re-assigned, never copied, so nothing is doubled;
 * repeat calls find nothing left to claim. Only for customer accounts with a
 * verified e-mail — a staff account never collects orders it typed in for
 * someone else. Solar projects do the same in lib/solarProjects.server.ts;
 * the energy profile merges through /api/energy/profile/merge.
 */
export async function claimGuestOrders(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true, role: true, deletedAt: true } })
  if (!user?.email || !user.emailVerified || user.deletedAt || user.role !== 'USER') return 0
  const r = await prisma.order.updateMany({
    where: { userId: null, email: { equals: user.email.trim(), mode: 'insensitive' } },
    data: { userId },
  })
  return r.count
}
