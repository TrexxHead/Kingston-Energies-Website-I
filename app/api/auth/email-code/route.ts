import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createCode, dropCode, normalizeEmail } from '@/lib/auth/emailCode'
import { isEmailConfigured, sendSignInCode } from '@/lib/email'
import { clientIp, rateLimit } from '@/lib/rateLimit'

const schema = z.object({ email: z.string().trim().email().max(254) })
const TOO_MANY = 'Too many codes requested. Please wait a while and try again.'

export async function POST(request: Request) {
  if (!isEmailConfigured()) return NextResponse.json({ error: 'Sign-in codes aren’t available right now.' }, { status: 503 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  const email = normalizeEmail(parsed.data.email)

  for (const rl of [await rateLimit(`code-ip:${clientIp(request)}`, 10, 15 * 60_000), await rateLimit(`code-email:${email}`, 5, 60 * 60_000)])
    if (!rl.ok) return NextResponse.json({ error: TOO_MANY }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  // Says the same thing whether or not the address has an account.
  try {
    await sendSignInCode(email, await createCode(email))
  } catch (e) {
    console.error('[auth] sign-in code not sent:', e)
    await dropCode(email).catch(() => {})
    return NextResponse.json({ error: 'We couldn’t send the code. Please try again in a few minutes.' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
