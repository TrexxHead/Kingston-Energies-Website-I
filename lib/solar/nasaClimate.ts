import { yieldFromClimate } from '@/lib/energy/engine/panelSun'
import type { SpecificYield } from '@/lib/energy/engine/solar'
import type { YieldQuery } from './pvgis'

/**
 * Backup for PVGIS: NASA POWER's 25-year average sunlight and temperature (free,
 * no key). It covers areas about 100 km across, so it can't tell one hillside
 * from another; PVGIS is used whenever it answers.
 */
export const NASA_CLIMATE_ATTRIBUTION = 'NASA POWER 25-year averages, for an area about 100 km across (standing in while the EU’s PVGIS service is offline)'
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export const nasaClimateUrl = (lat: number, lng: number) =>
  `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,T2M&community=RE&longitude=${lng.toFixed(1)}&latitude=${lat.toFixed(1)}&format=JSON`

/** Strict: a missing or flagged (-999) month means no answer, never a guess. */
export function parseNasaClimate(json: unknown, q: YieldQuery): SpecificYield | null {
  const p = (json as { properties?: { parameter?: Record<string, Record<string, number>> } })?.properties?.parameter
  const row = (key: string) => MONTHS.map((m) => Number(p?.[key]?.[m] ?? NaN))
  return yieldFromClimate({ total: row('ALLSKY_SFC_SW_DWN'), diffuse: row('ALLSKY_SFC_SW_DIFF'), airC: row('T2M') }, q, 'NASA POWER 25-year averages')
}
