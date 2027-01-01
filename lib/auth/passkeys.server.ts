import { randomBytes } from 'crypto'
import { cookies, headers } from 'next/headers'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { prisma } from '@/lib/prisma'
import { rpFromHost } from './rp'

const COOKIE = 'ke-passkey-ask'
const TTL_MS = 5 * 60_000
export const MAX_PASSKEYS = 10

let ready: { value: boolean; until: number } | null = null
/** False until prisma/sql/passkeys.sql has been run, so nothing offers a passkey that can't work. */
export async function passkeysReady(): Promise<boolean> {
  if (ready && ready.until > Date.now()) return ready.value
  const value = await prisma.passkey.findFirst({ select: { id: true } }).then(() => true, () => false)
  ready = { value, until: Date.now() + (value ? 60 * 60_000 : 60_000) }
  return value
}

const rp = async () => rpFromHost((await headers()).get('host') ?? 'localhost')

/** The random question the device signs: kept here, used once, tied to this browser by a cookie. */
async function remember(kind: string, challenge: string) {
  const id = randomBytes(16).toString('hex')
  await prisma.verificationToken.deleteMany({ where: { identifier: { startsWith: 'passkey:' }, expires: { lt: new Date() } } })
  await prisma.verificationToken.create({ data: { identifier: `passkey:${kind}:${id}`, token: challenge, expires: new Date(Date.now() + TTL_MS) } })
  ;(await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: (await rp()).origin.startsWith('https'), path: '/', maxAge: TTL_MS / 1000 })
}
async function recall(kind: string): Promise<string | null> {
  const id = (await cookies()).get(COOKIE)?.value
  if (!id) return null
  const where = { identifier: `passkey:${kind}:${id}` }
  const row = await prisma.verificationToken.findFirst({ where })
  if (!row) return null
  const gone = await prisma.verificationToken.deleteMany({ where })
  return gone.count === 1 && row.expires > new Date() ? row.token : null
}

export async function askToSignIn() {
  const options = await generateAuthenticationOptions({ rpID: (await rp()).id, userVerification: 'required' })
  await remember('in', options.challenge)
  return options
}

/** The account the passkey belongs to, or null if anything doesn't check out. */
export async function signInWithPasskey(response: AuthenticationResponseJSON) {
  const challenge = await recall('in')
  if (!challenge || typeof response?.id !== 'string') return null
  const key = await prisma.passkey.findUnique({
    where: { id: response.id },
    include: { user: { select: { id: true, email: true, name: true, role: true, emailVerified: true, deletedAt: true } } },
  })
  if (!key) return null
  const { id, origin } = await rp()
  const checked = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: id,
    requireUserVerification: true,
    credential: { id: key.id, publicKey: new Uint8Array(key.publicKey), counter: Number(key.counter), transports: key.transports as AuthenticatorTransportFuture[] },
  }).catch(() => null)
  if (!checked?.verified) return null
  if (key.user.deletedAt) throw new Error('ACCOUNT_DELETED')
  await prisma.passkey.update({ where: { id: key.id }, data: { counter: checked.authenticationInfo.newCounter, lastUsedAt: new Date() } })
  return key.user
}

export async function askToAdd(user: { id: string; email: string; name: string | null }) {
  const have = await prisma.passkey.findMany({ where: { userId: user.id }, select: { id: true, transports: true } })
  if (have.length >= MAX_PASSKEYS) return null
  const options = await generateRegistrationOptions({
    rpName: 'Kingston Energies',
    rpID: (await rp()).id,
    userID: new TextEncoder().encode(user.id),
    userName: user.email,
    userDisplayName: user.name ?? user.email,
    attestationType: 'none',
    excludeCredentials: have.map((k) => ({ id: k.id, transports: k.transports as AuthenticatorTransportFuture[] })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  })
  await remember(`add-${user.id}`, options.challenge)
  return options
}

export async function addPasskey(userId: string, response: RegistrationResponseJSON, name: string): Promise<boolean> {
  const challenge = await recall(`add-${userId}`)
  if (!challenge) return false
  const { id, origin } = await rp()
  const checked = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: id, requireUserVerification: true }).catch(() => null)
  if (!checked?.verified) return false
  const c = checked.registrationInfo.credential
  await prisma.passkey.create({
    data: { id: c.id, userId, publicKey: Buffer.from(c.publicKey), counter: c.counter, transports: response.response.transports ?? [], name },
  })
  return true
}
