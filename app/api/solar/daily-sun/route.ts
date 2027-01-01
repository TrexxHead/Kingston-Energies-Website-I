import { NextResponse } from 'next/server'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { PARISHES, PARISH_IDS, type ParishId } from '@/lib/map/parishes'
import { climatologyUrl, dailyUrl, NASA_POWER_ATTRIBUTION, sunRatios } from '@/lib/solar/dailySun'

const q = z.object({ parish: z.enum(PARISH_IDS as [ParishId, ...ParishId[]]), year: z.coerce.number().int().min(2001).max(2100) })

/**
 * GET /api/solar/daily-sun?parish&year: each day's sunlight that year against
 * the usual for its month. Whole parish-years, so everyone shares one cached
 * answer and NASA sees at most one request per parish-year a day.
 */
export async function GET(request: Request) {
  const rl = await rateLimit(`daily-sun:${clientIp(request)}`, 30, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 })
  const parsed = q.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  const today = new Date().toISOString().slice(0, 10)
  if (!parsed.success || parsed.data.year > Number(today.slice(0, 4))) return NextResponse.json({ error: 'Choose a parish and a past year.' }, { status: 400 })
  const { center } = PARISHES.find((p) => p.id === parsed.data.parish)!
  const { year } = parsed.data
  const end = `${year}-12-31` < today ? `${year}-12-31` : today
  const get = async (url: string, days: number) => {
    const res = await fetch(url, { next: { revalidate: 60 * 60 * 24 * days }, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`NASA POWER ${res.status}`)
    return res.json()
  }
  try {
    const [daily, usual] = await Promise.all([get(dailyUrl(center.lat, center.lng, `${year}-01-01`, end), 1), get(climatologyUrl(center.lat, center.lng), 90)])
    const ratios = sunRatios(daily, usual)
    if (!ratios) throw new Error('NASA POWER response not understood')
    return NextResponse.json({ ratios, attribution: NASA_POWER_ATTRIBUTION }, { headers: { 'Cache-Control': 'public, max-age=21600' } })
  } catch (e) {
    console.warn('[solar] NASA POWER unavailable:', (e as Error).message)
    return NextResponse.json({ error: 'Day-by-day sunlight (NASA POWER) is unavailable right now.' }, { status: 503 })
  }
}
