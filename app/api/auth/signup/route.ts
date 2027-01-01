import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/password'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { sendVerificationEmail } from '@/lib/email'

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

const signupSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  // Optional username (letters, numbers, dot, underscore, hyphen) usable at login.
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only use letters, numbers, and . _ -')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8).max(72),
})

export async function POST(request: Request) {
  // 5 sign-up attempts per IP per 10 minutes — blunts credential-stuffing / spam accounts.
  const rl = await rateLimit(`signup:${clientIp(request)}`, 5, 10 * 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } }
    )
  }

  const body = await request.json()
  const parsed = signupSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid signup details' }, { status: 400 })
  }

  const { name, password } = parsed.data
  // Ann@x and ann@x are the same inbox, so they are the same account.
  const email = parsed.data.email.toLowerCase()
  const username = parsed.data.username ? parsed.data.username.trim() : null

  const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } })
  if (existing) {
    return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })
  }

  if (username) {
    const usernameTaken = await prisma.user.findUnique({ where: { username } })
    if (usernameTaken) {
      return NextResponse.json({ error: 'That username is already taken' }, { status: 409 })
    }
  }

  const hashed = await hashPassword(password)

  const user = await prisma.user.create({
    data: {
      name,
      email,
      username,
      password: hashed,
      role: 'USER',
    },
  })

  const token = randomBytes(32).toString('hex')
  await prisma.verificationToken.create({
    data: { identifier: email, token, expires: new Date(Date.now() + VERIFICATION_TTL_MS) },
  })

  const verifyUrl = `${siteUrl}/api/auth/verify?token=${token}&email=${encodeURIComponent(email)}`
  await sendVerificationEmail({ to: email, name, verifyUrl })

  return NextResponse.json({ id: user.id, email: user.email }, { status: 201 })
}
