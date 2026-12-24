import type { SpecificYield } from './solar'

/**
 * Panel output from a place's average month of sunlight, for when only
 * flat-ground sunlight is published (NASA POWER) and not finished panel output.
 *
 * Standard textbook method (Duffie & Beckman, Solar Engineering of Thermal
 * Processes): each month's average day is spread over the hours (Collares-Pereira
 * & Rabl for total, Liu & Jordan for diffuse), turned onto the panel (isotropic
 * sky), then reduced for glass reflection, panel heat and the system losses.
 */
export const PANEL_SUN = {
  /** Share of sunlight the ground reflects. */
  groundReflectance: 0.2,
  /** ASHRAE incidence factor for glass. */
  glassB0: 0.05,
  /** °C the panel runs above the air, per W/m² (roof-mounted, limited airflow). */
  heatPerWm2: 0.034,
  /** Daytime air against the 24-hour average, °C. */
  daytimeWarmerC: 2,
  /** Output lost per °C above 25 °C, crystalline silicon. */
  tempCoefficient: 0.004,
} as const

/** Klein's representative day of each month. */
const DAY = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]
const DAYS_IN = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const RAD = Math.PI / 180
const STEPS = 96

export interface ClimateMonths {
  /** Sunlight on flat ground, kWh/m² a day, Jan–Dec. */
  total: number[]
  /** The part of it that is diffuse, kWh/m² a day. */
  diffuse: number[]
  /** Average air temperature, °C. */
  airC: number[]
}

/** One average day of a month: sunlight on the panel, and output per kWp before system losses. */
export function panelDay(m: number, latDeg: number, tiltDeg: number, aspectDeg: number, total: number, diffuse: number, airC: number): { sun: number; output: number } {
  const lat = latDeg * RAD
  const tilt = tiltDeg * RAD
  const az = aspectDeg * RAD
  const dec = 23.45 * RAD * Math.sin(((2 * Math.PI) / 365) * (284 + DAY[m]))
  const ws = Math.acos(Math.min(1, Math.max(-1, -Math.tan(lat) * Math.tan(dec))))
  const a = 0.409 + 0.5016 * Math.sin(ws - 60 * RAD)
  const b = 0.6609 - 0.4767 * Math.sin(ws - 60 * RAD)
  const dw = (2 * ws) / STEPS
  const hours = dw / (15 * RAD)
  const slots = Array.from({ length: STEPS }, (_, i) => {
    const w = -ws + (i + 0.5) * dw
    const shape = Math.cos(w) - Math.cos(ws)
    return { w, t: (a + b * Math.cos(w)) * shape, d: shape }
  })
  const tSum = slots.reduce((s, x) => s + x.t, 0) * hours
  const dSum = slots.reduce((s, x) => s + x.d, 0) * hours
  let sun = 0
  let output = 0
  for (const { w, t, d } of slots) {
    const G = (total * t) / tSum
    const Gd = Math.min(G, (diffuse * d) / dSum)
    const cosZ = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(w)
    const cosI = Math.max(
      0,
      Math.sin(dec) * Math.sin(lat) * Math.cos(tilt) -
        Math.sin(dec) * Math.cos(lat) * Math.sin(tilt) * Math.cos(az) +
        Math.cos(dec) * Math.cos(lat) * Math.cos(tilt) * Math.cos(w) +
        Math.cos(dec) * Math.sin(lat) * Math.sin(tilt) * Math.cos(az) * Math.cos(w) +
        Math.cos(dec) * Math.sin(tilt) * Math.sin(az) * Math.sin(w),
    )
    const beam = (G - Gd) * (cosI / Math.max(cosZ, 0.05))
    const rest = Gd * ((1 + Math.cos(tilt)) / 2) + G * PANEL_SUN.groundReflectance * ((1 - Math.cos(tilt)) / 2)
    const glass = cosI > 0.05 ? Math.max(0, 1 - PANEL_SUN.glassB0 * (1 / cosI - 1)) : 0
    const onPanel = beam + rest
    const panelC = airC + PANEL_SUN.daytimeWarmerC + PANEL_SUN.heatPerWm2 * onPanel * 1000
    sun += onPanel * hours
    output += (beam * glass + rest * (1 - PANEL_SUN.glassB0)) * (1 - PANEL_SUN.tempCoefficient * (panelC - 25)) * hours
  }
  return { sun, output }
}

/** kWh per kWp by month from average sunlight. No year-to-year spread is claimed: the source doesn't give one. */
export function yieldFromClimate(c: ClimateMonths, q: { lat: number; tiltDeg: number; aspectDeg: number; lossPct: number }, source: string): SpecificYield | null {
  const good = (xs: number[], lo: number, hi: number) => xs.length === 12 && xs.every((x) => Number.isFinite(x) && x > lo && x < hi)
  if (!good(c.total, 0.5, 10) || !good(c.diffuse, 0, 6) || !good(c.airC, -10, 45)) return null
  const days = c.total.map((h, m) => panelDay(m, q.lat, q.tiltDeg, q.aspectDeg, h, Math.min(h, c.diffuse[m]), c.airC[m]))
  const monthly = days.map((d, m) => d.output * DAYS_IN[m] * (1 - q.lossPct / 100))
  return {
    annual: monthly.reduce((a, x) => a + x, 0),
    annualSd: null,
    monthly,
    monthlyIrradiation: days.map((d, m) => d.sun * DAYS_IN[m]),
    tiltDeg: q.tiltDeg,
    aspectDeg: q.aspectDeg,
    lossPct: q.lossPct,
    source,
  }
}
