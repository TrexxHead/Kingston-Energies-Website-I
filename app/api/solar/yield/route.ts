import { NextResponse } from 'next/server'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { pvgisUrl, parsePvgis, PVGIS_ATTRIBUTION } from '@/lib/solar/pvgis'
import { nasaClimateUrl, parseNasaClimate, NASA_CLIMATE_ATTRIBUTION } from '@/lib/solar/nasaClimate'
import { JAMAICA_BOUNDS } from '@/lib/map/parishes'

const MONTH = 60 * 60 * 24 * 30

const q = z.object({
  lat: z.coerce.number().min(JAMAICA_BOUNDS.south - 0.1).max(JAMAICA_BOUNDS.north + 0.1),
  lng: z.coerce.number().min(JAMAICA_BOUNDS.west - 0.1).max(JAMAICA_BOUNDS.east + 0.1),
  tilt: z.coerce.number().min(0).max(60),
  aspect: z.coerce.number().min(-180).max(180),
  loss: z.coerce.number().min(0).max(40).default(14),
})

/**
 * GET /api/solar/yield?lat&lng&tilt&aspect[&loss] — PVGIS specific yield
 * for 1 kWp. Rounded to ~100 m: PVGIS includes the hills round
 * the spot, and those change over a kilometre.
 * If PVGIS is down, NASA POWER averages stand in and the attribution says so;
 * if both are down the caller gets 503 and must say so.
 */
export async function GET(request: Request) {
  const rl = await rateLimit(`solar-yield:${clientIp(request)}`, 60, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests — try again shortly.' }, { status: 429 })
  const parsed = q.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) return NextResponse.json({ error: 'Choose a roof in Jamaica.' }, { status: 400 })
  const p = parsed.data
  const query = { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000, tiltDeg: Math.round(p.tilt), aspectDeg: Math.round(p.aspect / 5) * 5, lossPct: Math.round(p.loss) }
  try {
    // redirect: 'manual' — when PVGIS is closed it redirects to a notice page. Following that would
    // save the notice as if it were data for 30 days, long after the service is back.
    const res = await fetch(pvgisUrl(query), { redirect: 'manual', next: { revalidate: MONTH }, signal: AbortSignal.timeout(9_000) })
    if (res.status !== 200) throw new Error(`PVGIS ${res.status}`)
    const y = parsePvgis(await res.json(), query)
    if (!y) throw new Error('PVGIS response not understood')
    return NextResponse.json({ yield: y, attribution: PVGIS_ATTRIBUTION, query }, { headers: { 'Cache-Control': 'public, max-age=86400' } })
  } catch (e) {
    console.warn('[solar] PVGIS unavailable, trying NASA POWER:', (e as Error).message)
  }
  try {
    const res = await fetch(nasaClimateUrl(query.lat, query.lng), { next: { revalidate: MONTH }, signal: AbortSignal.timeout(12_000) })
    if (!res.ok) throw new Error(`NASA POWER ${res.status}`)
    const y = parseNasaClimate(await res.json(), query)
    if (!y) throw new Error('NASA POWER response not understood')
    // Kept briefly, so PVGIS takes over again soon after it returns.
    return NextResponse.json({ yield: y, attribution: NASA_CLIMATE_ATTRIBUTION, query }, { headers: { 'Cache-Control': 'public, max-age=3600' } })
  } catch (e) {
    console.warn('[solar] NASA POWER unavailable:', (e as Error).message)
    return NextResponse.json({ error: 'Both of our solar data sources are unavailable right now, so we can’t estimate output. Please try again later.' }, { status: 503 })
  }
}
