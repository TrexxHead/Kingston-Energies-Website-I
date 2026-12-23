import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import { prisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/password'
import { claimGuestOrders } from '@/lib/guestClaim.server'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        // Value may be an email address OR a username — see the OR lookup below.
        email: { label: 'Email or username', type: 'text' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const identifier = credentials.email.trim()
        // Match email or username, case-insensitively (users don't remember case).
        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { email: { equals: identifier, mode: 'insensitive' } },
              { username: { equals: identifier, mode: 'insensitive' } },
            ],
          },
        }).catch((e) => {
          // Not the visitor's mistake, so never "invalid password"; the detail stays in the log.
          console.error('[auth] sign-in lookup failed:', e)
          throw new Error('SIGN_IN_UNAVAILABLE')
        })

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
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? ''
    })
  ],
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  callbacks: {
    async signIn({ user, account }: any) {
      if (account?.provider === 'google') {
        if (!user.email) return false

        const dbUser = await prisma.user.upsert({
          where: { email: user.email },
          update: { name: user.name ?? undefined },
          create: {
            email: user.email,
            name: user.name ?? user.email,
            password: '',
            role: 'USER',
            emailVerified: new Date(),
          },
        })

        if (dbUser.deletedAt) {
          return '/login?error=ACCOUNT_DELETED'
        }

        // Google already verifies the email — mark existing unverified accounts verified too.
        if (!dbUser.emailVerified) {
          await prisma.user.update({ where: { id: dbUser.id }, data: { emailVerified: new Date() } })
        }

        user.id = dbUser.id
        user.role = dbUser.role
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
