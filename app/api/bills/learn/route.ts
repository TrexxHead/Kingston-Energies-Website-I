import { NextResponse } from 'next/server'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { billFigures, learnContext, MAX_BILLS, READ_FIELDS, readOutcome } from '@/lib/bills/savedBill'
import { learnFromBills } from '@/lib/bills/learning.server'

/**
 * POST /api/bills/learn — the customer has checked these figures and left
 * "help improve" on. Keeps rounded figures with nothing that identifies them;
 * nothing about who sent them is stored or logged.
 */
const body = z.object({
  bills: z.array(billFigures).min(1).max(MAX_BILLS),
  context: learnContext.default({}),
  outcomes: z.array(readOutcome).max(MAX_BILLS * READ_FIELDS.length).default([]),
})

export async function POST(request: Request) {
  const rl = await rateLimit(`bills-learn:${clientIp(request)}`, 10, 60 * 60_000)
  if (!rl.ok) return NextResponse.json({ learned: 0 }, { status: 429 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Those figures couldn’t be used.' }, { status: 400 })
  try {
    return NextResponse.json({ learned: await learnFromBills(parsed.data.bills.filter((b) => b.source !== 'app'), parsed.data.context, parsed.data.outcomes) })
  } catch (e) {
    logServerError(e, { path: '/api/bills/learn' })
    return NextResponse.json({ learned: 0 }, { status: 503 })
  }
}
