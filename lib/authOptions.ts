import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import AzureADProvider from 'next-auth/providers/azure-ad'
import { findLinkedUser, signInVerifiedEmail } from '@/lib/auth/accounts.server'
import { useCode } from '@/lib/auth/emailCode'
import { signInWithPasskey } from '@/lib/auth/passkeys.server'
import { dropLink, holdLink, readLink } from '@/lib/auth/pendingLink.server'
import { googleOn, microsoftOn } from '@/lib/auth/ways.server'
import { clientIp, rateLimit } from '@/lib/rateLimit'
import { prisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/password'
import { claimGuestOrders } from '@/lib/guestClaim.server'

// A database fault is not the visitor's mistake, so it never reads as "wrong password"; the detail stays in the log.
const orUnavailable = <T>(p: Promise<T>): Promise<T> =>
  p.catch((e) => {
    if ((e as Error).message === 'ACCOUNT_DELETED') throw e
    console.error('[auth] sign-in lookup failed:', e)
    throw new Error('SIGN_IN_UNAVAILABLE')
  })

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        // Value may be an email address OR a username — see the OR lookup below.
        email: { label: 'Email or username', type: 'text' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const identifier = credentials.email.trim()
        const ip = clientIp(new Request('http://x', { headers: { 'x-forwarded-for': String(req?.headers?.['x-forwarded-for'] ?? 'anon') } }))
        if (!(await rateLimit(`login:${ip}:${identifier.toLowerCase()}`, 12, 15 * 60_000)).ok) throw new Error('TOO_MANY')
        // Match email or username, case-insensitively (users don't remember case).
        const user = await orUnavailable(prisma.user.findFirst({
          where: {
            OR: [
              { email: { equals: identifier, mode: 'insensitive' } },
              { username: { equals: identifier, mode: 'insensitive' } },
            ],
          },
        }))

        if (!user || !user.password) {
          return null
        }

        const isValid = await verifyPassword(credentials.password, user.password)
        if (!isValid) {
          return null
        }

        if (user.deletedAt) {
          throw new Error('ACCOUNT_DELETED')
        }

        if (!user.emailVerified) {
          throw new Error('EMAIL_NOT_VERIFIED')
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role
        }
      }
    }),
    CredentialsProvider({
      id: 'email-code',
      name: 'Email code',
      credentials: { email: { type: 'text' }, code: { type: 'text' }, name: { type: 'text' }, link: { type: 'text' } },
      async authorize(c) {
        if (!c?.email || !c.code) return null
        const ok = await orUnavailable(useCode(c.email, c.code.replace(/\s/g, '')))
        if (!ok) return null
        // Only when the visitor is on the "confirm your email" step does the waiting Microsoft account get connected.
        const pending = c.link === '1' ? await readLink() : null
        const user = await signInVerifiedEmail({
          email: c.email,
          name: c.name || pending?.name,
          link: pending ? { provider: pending.provider, providerAccountId: pending.providerAccountId } : undefined,
        })
        if (pending) await dropLink()
        return user
      },
    }),
    CredentialsProvider({
      id: 'passkey',
      name: 'Passkey',
      credentials: { response: { type: 'text' } },
      async authorize(c) {
        if (!c?.response || c.response.length > 20_000) return null
        let response
        try {
          response = JSON.parse(c.response)
        } catch {
          return null
        }
        return orUnavailable(signInWithPasskey(response))
      },
    }),
    ...(googleOn() ? [GoogleProvider({ clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! })] : []),
    ...(microsoftOn()
      ? [
          AzureADProvider({
            clientId: process.env.MICROSOFT_CLIENT_ID!,
            clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
            // Personal and work accounts. The library's default also downloads the profile photo into the session cookie; not needed.
            tenantId: 'common',
            profile: (p) => ({ id: p.sub, name: p.name, email: p.email ?? null }),
          }),
        ]
      : []),
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  callbacks: {
    async signIn({ user, account, profile }: any) {
      if (account?.type === 'oauth') {
        const link = { provider: account.provider, providerAccountId: account.providerAccountId }
        try {
          let dbUser = await findLinkedUser(link)
          if (!dbUser && account.provider === 'google') {
            if (!user.email || profile?.email_verified !== true) return false
            dbUser = await signInVerifiedEmail({ email: user.email, name: user.name, link })
          }
          if (!dbUser) {
            // Microsoft, first time: the address it gives isn't proof of ownership, so confirm it by code.
            await holdLink({ ...link, email: user.email ?? '', name: user.name ?? '' })
            return '/login?confirm=microsoft'
          }
          user.id = dbUser.id
          user.role = dbUser.role
          user.name = dbUser.name ?? user.name
          user.email = dbUser.email
        } catch (e) {
          if ((e as Error).message === 'ACCOUNT_DELETED') return '/login?error=ACCOUNT_DELETED'
          console.error('[auth] provider sign-in failed:', e)
          return '/login?error=SIGN_IN_UNAVAILABLE'
        }
      }

      // Orders placed as a guest with this (verified) e-mail move onto the
      // account — re-assigned, never copied (audit KE-021). Never blocks sign-in.
      if (user?.id) await claimGuestOrders(user.id).catch((e) => console.error('[auth] guest order claim failed:', e))

      return true
    },
    async jwt({ token, user }: any) {
      if (user) {
        token.id = user.id
        token.role = user.role
      }
      return token
    },
    async session({ session, token }: any) {
      if (session.user) {
        session.user.id = token.id
        session.user.role = token.role
      }
      return session
    }
  }
}
