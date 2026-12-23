import { prisma } from '@/lib/prisma'

export interface ProviderLink {
  provider: string
  providerAccountId: string
}

const pick = { id: true, email: true, name: true, role: true, emailVerified: true, deletedAt: true } as const

/** The account a Google or Microsoft identity was connected to earlier, if any. */
export async function findLinkedUser(link: ProviderLink) {
  const row = await prisma.account.findUnique({ where: { provider_providerAccountId: link }, select: { user: { select: pick } } })
  if (row?.user.deletedAt) throw new Error('ACCOUNT_DELETED')
  return row?.user ?? null
}

/**
 * Sign in the owner of an e-mail address that has just been proven (a code, or
 * Google vouching for it), creating the account if there isn't one.
 *
 * An account that was never confirmed may have been set up by someone else with
 * this address, so its password is cleared the moment the real owner arrives.
 */
export async function signInVerifiedEmail({ email, name, link }: { email: string; name?: string | null; link?: ProviderLink }) {
  const address = email.trim().toLowerCase()
  const find = () => prisma.user.findFirst({ where: { email: { equals: address, mode: 'insensitive' } }, select: pick })
  const cleanName = name?.trim().slice(0, 120) || null

  let user = await find()
  if (!user) {
    try {
      user = await prisma.user.create({ data: { email: address, name: cleanName, password: '', role: 'USER', emailVerified: new Date() }, select: pick })
    } catch (e) {
      user = await find() // two sign-ins at once: the other one made it
      if (!user) throw e
    }
  }
  if (user.deletedAt) throw new Error('ACCOUNT_DELETED')
  if (!user.emailVerified) {
    user = await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date(), password: '', name: cleanName ?? user.name }, select: pick })
  } else if (!user.name && cleanName) {
    user = await prisma.user.update({ where: { id: user.id }, data: { name: cleanName }, select: pick })
  }
  if (link) {
    await prisma.account.upsert({
      where: { provider_providerAccountId: link },
      update: {},
      create: { ...link, userId: user.id, type: 'oauth' },
    })
  }
  return user
}
