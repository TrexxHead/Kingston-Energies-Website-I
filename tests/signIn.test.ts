import { beforeEach, describe, expect, it, vi } from 'vitest'

type Tok = { identifier: string; token: string; expires: Date }
type U = { id: string; email: string; name: string | null; role: string; password: string; emailVerified: Date | null; deletedAt: Date | null }
const db = vi.hoisted(() => ({ tokens: [] as any[], users: [] as any[], accounts: [] as any[] }))

vi.mock('@/lib/prisma', () => {
  const hit = (t: Tok, w: any) =>
    (typeof w.identifier === 'string' ? t.identifier === w.identifier : w.identifier.in.includes(t.identifier)) &&
    (!w.token || t.token === w.token) && (!w.expires || t.expires > w.expires.gt)
  return {
    prisma: {
      verificationToken: {
        create: async ({ data }: any) => void db.tokens.push(data),
        count: async ({ where }: any) => db.tokens.filter((t) => hit(t, where)).length,
        deleteMany: async ({ where }: any) => {
          const before = db.tokens.length
          db.tokens = db.tokens.filter((t) => !hit(t, where))
          return { count: before - db.tokens.length }
        },
      },
      user: {
        findFirst: async ({ where }: any) => db.users.find((u: U) => u.email.toLowerCase() === where.email.equals) ?? null,
        create: async ({ data }: any) => {
          const u = { id: `u${db.users.length + 1}`, deletedAt: null, ...data }
          db.users.push(u)
          return u
        },
        update: async ({ where, data }: any) => Object.assign(db.users.find((u: U) => u.id === where.id), data),
      },
      account: {
        findUnique: async ({ where }: any) => {
          const k = where.provider_providerAccountId
          const a = db.accounts.find((x) => x.provider === k.provider && x.providerAccountId === k.providerAccountId)
          return a ? { user: db.users.find((u: U) => u.id === a.userId) } : null
        },
        upsert: async ({ create }: any) => void db.accounts.push(create),
      },
    },
  }
})

const held = vi.hoisted(() => ({ link: null as any }))
vi.mock('@/lib/auth/pendingLink.server', () => ({ holdLink: async (l: any) => void (held.link = l), readLink: async () => held.link, dropLink: async () => void (held.link = null) }))
vi.mock('@/lib/guestClaim.server', () => ({ claimGuestOrders: async () => 0 }))

import { createCode, hashCode, MAX_TRIES, useCode } from '@/lib/auth/emailCode'
import { findLinkedUser, signInVerifiedEmail } from '@/lib/auth/accounts.server'
import { sign, unsign } from '@/lib/auth/signed'
import { deviceName, rpFromHost } from '@/lib/auth/rp'
import { safeReturn, signInMessage } from '@/lib/auth/messages'

const user = (o: Partial<U>): U => ({ id: 'a', email: 'Ann@Example.test', name: 'Ann', role: 'USER', password: 'hash', emailVerified: new Date(), deletedAt: null, ...o })
const wrong = (code: string) => (code === '000000' ? '000001' : '000000')

beforeEach(() => {
  process.env.NEXTAUTH_SECRET = 'test-secret'
  db.tokens = []
  db.users = []
  db.accounts = []
})

describe('e-mailed codes', () => {
  it('are stored hashed and work once, in any letter case of the address', async () => {
    const code = await createCode('Ann@Example.test')
    expect(code).toMatch(/^\d{6}$/)
    expect(JSON.stringify(db.tokens)).not.toContain(`"${code}"`)
    expect(await useCode('ann@example.TEST', code)).toBe(true)
    expect(await useCode('ann@example.test', code)).toBe(false)
  })
  it('do not work for another address', async () => {
    const code = await createCode('ann@example.test')
    expect(await useCode('bob@example.test', code)).toBe(false)
    expect(hashCode('a@x.test', '123456')).not.toBe(hashCode('b@x.test', '123456'))
  })
  it('die after too many wrong tries, even if the right one follows', async () => {
    const code = await createCode('ann@example.test')
    for (let i = 0; i < MAX_TRIES; i++) expect(await useCode('ann@example.test', wrong(code))).toBe(false)
    expect(await useCode('ann@example.test', code)).toBe(false)
  })
  it('expire, and a new code replaces the old', async () => {
    const code = await createCode('ann@example.test')
    db.tokens.forEach((t) => (t.expires = new Date(Date.now() - 1)))
    expect(await useCode('ann@example.test', code)).toBe(false)
    await createCode('ann@example.test')
    expect(db.tokens).toHaveLength(1)
  })
  it('work only once when two requests race', async () => {
    const code = await createCode('ann@example.test')
    const r = await Promise.all([useCode('ann@example.test', code), useCode('ann@example.test', code)])
    expect(r.filter(Boolean)).toHaveLength(1)
  })
})

describe('signing in with a proven e-mail', () => {
  it('creates an account once', async () => {
    const a = await signInVerifiedEmail({ email: ' New@Example.test ', name: 'Neo' })
    const b = await signInVerifiedEmail({ email: 'new@example.test' })
    expect(a.id).toBe(b.id)
    expect(db.users).toHaveLength(1)
    expect(db.users[0]).toMatchObject({ email: 'new@example.test', role: 'USER', password: '' })
  })
  it('clears a password someone else set on an address they never confirmed', async () => {
    db.users.push(user({ emailVerified: null, password: 'attacker', name: 'Mallory' }))
    await signInVerifiedEmail({ email: 'ann@example.test', name: 'Ann' })
    expect(db.users[0]).toMatchObject({ password: '', name: 'Ann' })
    expect(db.users[0].emailVerified).toBeInstanceOf(Date)
  })
  it('keeps the password and role of a confirmed account', async () => {
    db.users.push(user({ role: 'ADMIN' }))
    expect((await signInVerifiedEmail({ email: 'ann@example.test', name: 'Other' })).role).toBe('ADMIN')
    expect(db.users[0]).toMatchObject({ password: 'hash', name: 'Ann' })
  })
  it('refuses a deleted account', async () => {
    db.users.push(user({ deletedAt: new Date() }))
    await expect(signInVerifiedEmail({ email: 'ann@example.test' })).rejects.toThrow('ACCOUNT_DELETED')
  })
  it('connects a provider, which then signs in by its own id', async () => {
    const link = { provider: 'azure-ad', providerAccountId: 'ms-1' }
    expect(await findLinkedUser(link)).toBeNull()
    const u = await signInVerifiedEmail({ email: 'ann@example.test', link })
    expect((await findLinkedUser(link))?.id).toBe(u.id)
    expect(await findLinkedUser({ ...link, providerAccountId: 'ms-2' })).toBeNull()
  })
})

describe('sign-in helpers', () => {
  it('rejects a carried value that was changed or has expired', () => {
    const v = sign({ a: 1 }, 1000, 's', 0)
    expect(unsign<{ a: number }>(v, 's', 500)?.a).toBe(1)
    expect(unsign(v, 's', 1001)).toBeNull()
    expect(unsign(v, 'other', 500)).toBeNull()
    expect(unsign('x' + v, 's', 500)).toBeNull()
    expect(unsign(undefined, 's')).toBeNull()
  })
  it('ties passkeys to the site, with or without www', () => {
    expect(rpFromHost('www.kingstonenergies.com')).toEqual({ id: 'kingstonenergies.com', origin: 'https://www.kingstonenergies.com' })
    expect(rpFromHost('localhost:3200')).toEqual({ id: 'localhost', origin: 'http://localhost:3200' })
  })
  it('names devices', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)')).toBe('iPhone')
    expect(deviceName('')).toBe('This device')
  })
  it('only returns to pages on this site', () => {
    expect(safeReturn('/checkout?x=1')).toBe('/checkout?x=1')
    for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', '/\t/evil.test', null]) expect(safeReturn(bad)).toBeNull()
  })
  it('never shows a raw error code', () => {
    expect(signInMessage('OAuthCallback')).toMatch(/didn’t go through/)
    expect(signInMessage('TOO_MANY')).toMatch(/wait/i)
  })
})

describe('first sign-in with a provider', () => {
  const go = async (provider: string, u: any, profile?: any) => {
    const { authOptions } = await import('@/lib/authOptions')
    return (authOptions.callbacks!.signIn as any)({ user: u, account: { type: 'oauth', provider, providerAccountId: 'p1' }, profile })
  }
  beforeEach(() => void (held.link = null))

  it('Google signs in only when it says the address is confirmed', async () => {
    expect(await go('google', { email: 'ann@example.test' }, { email_verified: false })).toBe(false)
    expect(db.users).toHaveLength(0)
    const u: any = { email: 'ann@example.test', name: 'Ann' }
    expect(await go('google', u, { email_verified: true })).toBe(true)
    expect(u.id).toBe(db.users[0].id)
  })
  it('Microsoft never opens an existing account on the address alone', async () => {
    db.users.push(user({ role: 'ADMIN' }))
    const u: any = { email: 'ann@example.test', name: 'Mallory' }
    expect(await go('azure-ad', u)).toBe('/login?confirm=microsoft')
    expect(u.role).toBeUndefined()
    expect(db.accounts).toHaveLength(0)
    expect(held.link).toMatchObject({ provider: 'azure-ad', providerAccountId: 'p1', email: 'ann@example.test' })
  })
  it('Microsoft signs straight in once connected, whatever address it sends', async () => {
    db.users.push(user({}))
    db.accounts.push({ provider: 'azure-ad', providerAccountId: 'p1', userId: 'a' })
    const u: any = { email: 'changed@other.test' }
    expect(await go('azure-ad', u)).toBe(true)
    expect(u).toMatchObject({ id: 'a', email: 'Ann@Example.test' })
  })
  it('sends a deleted account to the explanation', async () => {
    db.users.push(user({ deletedAt: new Date() }))
    expect(await go('google', { email: 'ann@example.test' }, { email_verified: true })).toBe('/login?error=ACCOUNT_DELETED')
  })
})
