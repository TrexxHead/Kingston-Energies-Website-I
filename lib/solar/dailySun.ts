/**
 * How sunny each day actually was, from NASA POWER (satellite-derived, no key).
 *
 * A day's figure is only ever used as a ratio to NASA's own 25-year average
 * for that month at the same point, so the two share a source and any
 * constant offset in it cancels. Days NASA has not published yet (about a
 * week behind) or marks missing are left out, never filled in.
 */
export const NASA_POWER_ATTRIBUTION = 'NASA Langley Research Center POWER Project'
const BASE = 'https://power.larc.nasa.gov/api/temporal'
const PARAM = 'ALLSKY_SFC_SW_DWN'
const MONTH_KEYS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function dailyUrl(lat: number, lng: number, start: string, end: string): string {
  const d = (s: string) => s.replace(/-/g, '')
  return `${BASE}/daily/point?parameters=${PARAM}&community=RE&longitude=${lng}&latitude=${lat}&start=${d(start)}&end=${d(end)}&format=JSON&time-standard=LST`
}
export const climatologyUrl = (lat: number, lng: number) => `${BASE}/climatology/point?parameters=${PARAM}&community=RE&longitude=${lng}&latitude=${lat}&format=JSON`

const series = (json: unknown): Record<string, number> | null => {
  const s = (json as { properties?: { parameter?: Record<string, Record<string, number>> } })?.properties?.parameter?.[PARAM]
  return s && typeof s === 'object' ? s : null
}

/** YYYY-MM-DD → that day's sunlight ÷ the usual for its month. */
export function sunRatios(daily: unknown, climatology: unknown): Record<string, number> | null {
  const day = series(daily)
  const usual = series(climatology)
  if (!day || !usual || MONTH_KEYS.some((k) => !(usual[k] > 0))) return null
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(day)) {
    if (!/^\d{8}$/.test(k) || !Number.isFinite(v) || v < 0) continue
    const ratio = v / usual[MONTH_KEYS[Number(k.slice(4, 6)) - 1]]
    // Outside this a Jamaican day isn't physical: treat it as a bad record.
    if (ratio > 0.02 && ratio < 1.9) out[`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6)}`] = Math.round(ratio * 1000) / 1000
  }
  return out
}
