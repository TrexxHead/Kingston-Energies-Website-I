import { NextResponse } from 'next/server'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { reviewCart } from '@/lib/cartValidation'

const schema = z.object({
  items: z.array(z.object({ name: z.string().min(1).max(160), price: z.number().min(0), qty: z.number().int().min(1).max(999) })).min(1).max(50),
})

/**
 * POST /api/cart/review — the cart's current prices and stock (audit KE-022),
 * so the cart page can show what changed before the customer gets to checkout.
 * Read-only; checkout re-checks everything itself.
 */
export async function POST(request: Request) {
  const rl = await rateLimit(`cart-review:${clientIp(request)}`, 60, 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'That cart could not be read.' }, { status: 400 })
  try {
    const lines = await reviewCart(parsed.data.items)
    return NextResponse.json({ lines, checkedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[cart/review] failed:', e)
    return NextResponse.json({ error: 'We couldn’t check your cart just now.' }, { status: 503 })
  }
}
