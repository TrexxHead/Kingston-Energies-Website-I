import { randomBytes } from 'crypto'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/password'
import { suppress } from '@/lib/suppression'
import { deleteBills } from '@/lib/bills/billStore.server'

/**
 * Deactivates a customer's own account. Everything they've generated —
 * orders, points, reviews, addresses, devices — stays exactly as it is; only
 * the ability to sign in and to be reached by automated marketing is
 * removed. The password is overwritten with a random, properly-hashed value
 * (never a plain string) so login stays impossible even if the deletedAt
 * check were ever bypassed.
 *
 * Saved electricity bills are the exception: they are kept only for the
 * customer's own use, so they (and any stored files) are deleted outright.
 */
export async function deactivateAccount(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
  if (!user) return

  // The table may not exist yet on an older database; closing the account must still work.
  await deleteBills(userId).catch((e) => console.error('[account] could not delete saved bills:', e))

  await prisma.user.update({
    where: { id: userId },
    data: { deletedAt: new Date(), password: await hashPassword(randomBytes(32).toString('hex')) },
  })

  // Rides the same suppression list every marketing send already checks
  // (campaigns, lifecycle automations, abandoned-cart recovery) — one write
  // stops every automated channel at once.
  await suppress(user.email, 'DELETED')
}
