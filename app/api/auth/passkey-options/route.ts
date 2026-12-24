import { NextResponse } from 'next/server'
import { askToSignIn, passkeysReady } from '@/lib/auth/passkeys.server'
import { clientIp, rateLimit } from '@/lib/rateLimit'

export async function POST(request: Request) {
  const rl = await rateLimit(`passkey:${clientIp(request)}`, 30, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
  if (!(await passkeysReady())) return NextResponse.json({ error: 'Passkeys aren’t available right now.' }, { status: 503 })
  return NextResponse.json(await askToSignIn())
}
