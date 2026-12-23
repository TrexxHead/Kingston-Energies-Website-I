import { createHmac, randomBytes, randomInt } from 'crypto'
import { prisma } from '@/lib/prisma'

/**
 * Six-digit sign-in codes sent by e-mail. Kept in VerificationToken under their
 * own prefixes, hashed, so they can't be mixed up with confirm or reset links.
 * A code works once, for ten minutes, and dies after five wrong tries.
 */
export const CODE_TTL_MS = 10 * 60_000
export const MAX_TRIES = 5

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export function hashCode(email: string, code: string, secret = process.env.NEXTAUTH_SECRET ?? ''): string {
  if (!secret) throw new Error('NEXTAUTH_SECRET is not set')
  return createHmac('sha256', secret).update(`email-code:${normalizeEmail(email)}:${code}`).digest('hex')
}

const codeKey = (email: string) => `code:${normalizeEmail(email)}`
const tryKey = (email: string) => `code-try:${normalizeEmail(email)}`

export async function dropCode(email: string): Promise<void> {
  await prisma.verificationToken.deleteMany({ where: { identifier: { in: [codeKey(email), tryKey(email)] } } })
}

/** Replaces any earlier code for this address. */
export async function createCode(email: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await dropCode(email)
  await prisma.verificationToken.create({
    data: { identifier: codeKey(email), token: hashCode(email, code), expires: new Date(Date.now() + CODE_TTL_MS) },
  })
  return code
}

export async function useCode(email: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false
  // Count the try before looking, so many guesses at once can't slip past the limit.
  await prisma.verificationToken.create({
    data: { identifier: tryKey(email), token: randomBytes(16).toString('hex'), expires: new Date(Date.now() + CODE_TTL_MS) },
  })
  const tries = await prisma.verificationToken.count({ where: { identifier: tryKey(email) } })
  if (tries > MAX_TRIES) {
    await prisma.verificationToken.deleteMany({ where: { identifier: codeKey(email) } })
    return false
  }
  // Deleting is the check: only one request can remove the row, so a code can't be used twice.
  const hit = await prisma.verificationToken.deleteMany({
    where: { identifier: codeKey(email), token: hashCode(email, code), expires: { gt: new Date() } },
  })
  if (hit.count !== 1) return false
  await dropCode(email)
  return true
}
