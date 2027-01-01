import { NextResponse } from 'next/server'
import { nhcFeedUrl, parseCurrentStorms, NHC_ATTRIBUTION } from '@/lib/storm/nhc'

export const dynamic = 'force-dynamic'

let memory: { at: number; body: object } | null = null
const HEADERS = { headers: { 'Cache-Control': 'public, max-age=300' } }

/**
 * GET /api/storm/active — Atlantic systems from the NHC public feed, kept
 * 10 minutes in memory. Not Next's data cache: that hands the first visitor
 * after a quiet spell the old answer, days old, while it refreshes. If NHC can't be reached the caller gets 503 and
 * must say so (and point to the official sources) — "no storms" is only
 * ever shown when NHC itself says the list is empty.
 */
export async function GET() {
  if (memory && Date.now() - memory.at < 10 * 60_000) return NextResponse.json(memory.body, HEADERS)
  try {
    const res = await fetch(nhcFeedUrl(), { cache: 'no-store', signal: AbortSignal.timeout(10_000), headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`NHC ${res.status}`)
    const parsed = parseCurrentStorms(await res.json())
    if (!parsed) throw new Error('NHC response not understood')
    const storms = parsed.storms.filter((s) => s.basin === 'atlantic')
    const body = { storms, dropped: parsed.dropped, checkedAt: new Date().toISOString(), attribution: NHC_ATTRIBUTION }
    memory = { at: Date.now(), body }
    return NextResponse.json(body, HEADERS)
  } catch (e) {
    console.warn('[storm] NHC unavailable:', (e as Error).message)
    return NextResponse.json({ error: 'We couldn’t reach the National Hurricane Center just now.' }, { status: 503 })
  }
}
