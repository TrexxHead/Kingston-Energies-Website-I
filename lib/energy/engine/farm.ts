import { type CalcResult, type Assumption, refuse, isPositive, isNonNegative } from './result'
import type { Range } from './basis'

/**
 * Business & farm tools (roadmap W3).
 *
 * Generator fuel: from the fuel-use figures in the generator's own manual
 * (litres per hour at given loads). Between two figures fuel use is taken as
 * linear in load; below the lowest figure we use that figure (so runtime is
 * never overstated); above the highest we extend the line up to full load.
 * With a single figure we only answer near that load — we don't invent a curve.
 *
 * Solar water pump: hydraulic energy = ρ·g·V·H, divided by the pump-and-motor
 * ("wire-to-water") efficiency, against the solar yield of the least sunny
 * month of an average year from PVGIS (with its year-to-year spread when
 * PVGIS gives it) — an average-year figure, not a guarantee.
 */

export interface FuelPoint {
  /** Share of rated output, 0–1 (e.g. 0.5 for "50% load"). */
  loadFraction: number
  litresPerHour: number
}

export interface GeneratorInput {
  ratedKw: number
  points: FuelPoint[]
  averageLoadKw: number
  tankLitres?: number
  fuelPricePerL?: number
}

export interface GeneratorResult {
  loadFraction: number
  litresPerHour: number
  hoursPerTank: number | null
  costPerHour: number | null
  costPerKwh: number | null
  /** True when the load is below the lowest manual figure, so fuel use is an upper bound. */
  atLeast: boolean
  /** How fuel use was read from the manual (audit §19.1e). */
  method: 'at_figure' | 'interpolated' | 'below_lowest' | 'above_highest' | 'single_figure'
  /** Load shares of the manual figures used, e.g. [0.5, 1]. */
  between: number[]
}

/** Single-figure tolerance: answer only within ±10 percentage points of the stated load. */
export const SINGLE_POINT_TOLERANCE = 0.1

export function generatorFuel(i: GeneratorInput): CalcResult<GeneratorResult> {
  if (!isPositive(i.ratedKw)) return refuse('missing_input', ['ratedKw'], 'Enter the generator’s rated output (kW) from its label.')
  if (!isPositive(i.averageLoadKw)) return refuse('missing_input', ['averageLoadKw'], 'Enter the average load you’ll run (kW).')
  const pts = i.points.filter((p) => p.loadFraction > 0 && p.loadFraction <= 1.1 && isPositive(p.litresPerHour)).sort((a, b) => a.loadFraction - b.loadFraction)
  if (!pts.length) return refuse('missing_input', ['points'], 'Enter at least one fuel-use figure from the manual (litres per hour at a given load).')
  const f = i.averageLoadKw / i.ratedKw
  if (f > 1) return refuse('invalid_input', ['averageLoadKw'], `That load is ${Math.round(f * 100)}% of the rated output — the generator can’t run it continuously.`)
  const warnings: string[] = []
  const assumptions: Assumption[] = []
  if (f > 0.8) warnings.push('Running above about 80% of rated output for long periods shortens a generator’s life; check the manual’s continuous (prime) rating.')

  let lph: number
  let atLeast = false
  let method: GeneratorResult['method'] = 'at_figure'
  let between: number[] = []
  if (pts.length === 1) {
    if (Math.abs(pts[0].loadFraction - f) > SINGLE_POINT_TOLERANCE)
      return refuse('missing_input', ['points'], `The manual figure is for ${Math.round(pts[0].loadFraction * 100)}% load; your load is ${Math.round(f * 100)}%. Add a second figure (most manuals give ½ and full load) to estimate in between.`)
    lph = pts[0].litresPerHour
    method = Math.abs(pts[0].loadFraction - f) < 1e-9 ? 'at_figure' : 'single_figure'
    between = [pts[0].loadFraction]
    assumptions.push({ id: 'gen.single_point', description: `Fuel use taken from the manual figure at ${Math.round(pts[0].loadFraction * 100)}% load.` })
  } else if (f <= pts[0].loadFraction) {
    lph = pts[0].litresPerHour
    atLeast = f < pts[0].loadFraction
    method = atLeast ? 'below_lowest' : 'at_figure'
    between = [pts[0].loadFraction]
    if (atLeast) assumptions.push({ id: 'gen.floor', description: `Below the lowest manual figure (${Math.round(pts[0].loadFraction * 100)}% load) we use that figure, so fuel use may be a little lower and runtime a little longer.` })
  } else {
    let a = pts[pts.length - 2]
    let b = pts[pts.length - 1]
    for (let k = 0; k < pts.length - 1; k++) if (f <= pts[k + 1].loadFraction) {
      a = pts[k]
      b = pts[k + 1]
      break
    }
    lph = a.litresPerHour + ((b.litresPerHour - a.litresPerHour) * (f - a.loadFraction)) / (b.loadFraction - a.loadFraction)
    between = [a.loadFraction, b.loadFraction]
    if (f > pts[pts.length - 1].loadFraction + 1e-9) {
      method = 'above_highest'
      assumptions.push({ id: 'gen.extrapolated', description: `Above the highest manual figure (${Math.round(b.loadFraction * 100)}% load) — the line through the last two figures is extended, so this is less certain.` })
    } else if (pts.some((p) => Math.abs(p.loadFraction - f) < 1e-9)) {
      method = 'at_figure'
    } else {
      method = 'interpolated'
      assumptions.push({ id: 'gen.linear', description: 'Fuel use is taken as a straight line between the manual’s figures.' })
    }
  }

  const tank = isPositive(i.tankLitres) ? i.tankLitres : null
  const price = isNonNegative(i.fuelPricePerL) && i.fuelPricePerL > 0 ? i.fuelPricePerL : null
  return {
    ok: true,
    value: {
      loadFraction: f,
      litresPerHour: lph,
      hoursPerTank: tank ? tank / lph : null,
      costPerHour: price ? lph * price : null,
      costPerKwh: price ? (lph * price) / i.averageLoadKw : null,
      atLeast,
      method,
      between,
    },
    basis: 'manufacturer',
    assumptions,
    warnings,
  }
}

export interface PumpInput {
  /** Water needed per day, cubic metres (1 m³ = 1,000 L). */
  dailyWaterM3: number
  /** Total dynamic head: lift from water level to outlet plus pipe friction, metres. Used when staticLiftM isn't given. */
  totalHeadM?: number
  /** Vertical lift from the water level to the outlet, m (audit §19.2c). */
  staticLiftM?: number
  /** Pipe friction loss, m — from the supplier's pipe chart. Blank = not included (said). */
  frictionM?: number
  /** How far the water level falls in the dry season, m. */
  seasonalDropM?: number
  /** Hours a day the pump runs (sun hours it pumps) — gives the flow rate the pump must deliver. */
  pumpingHours?: number
  /** Separate controller/inverter efficiency, 0–1, when the pump's figure doesn't include it. */
  controllerEfficiency?: number
  /** PVGIS year-to-year SD of each month's kWh per kWp — the range for a duller-than-average month. */
  monthlySd?: number[]
  /** Panel size the visitor is considering, W — for a panel count. */
  panelWatts?: number
  /** Days of water to store for cloudy spells. */
  storageDays?: number
  /** Wire-to-water efficiency of the pump + motor (+ controller), 0–1, from its datasheet; assumed range if omitted. */
  pumpEfficiency?: number
  /** PVGIS monthly kWh for 1 kWp at the site (12 values, Jan–Dec). */
  monthlyKwhPerKwp: number[]
}

export interface PumpResult {
  hydraulicKwhPerDay: number
  electricalKwhPerDay: Range
  worstMonth: number
  worstDailyKwhPerKwp: number
  /** Worst month in a duller-than-average year (mean − 1 SD), when PVGIS gives the SD. */
  worstDailyKwhPerKwpLow: number | null
  pvKwp: Range
  /** True when the range is a real spread (not one number repeated). */
  hasRange: boolean
  head: { static: number | null; friction: number | null; seasonal: number | null; total: number }
  /** Litres per minute the pump must deliver at that head, when pumping hours are given. */
  flowLpm: number | null
  panels: { low: number; high: number } | null
  storageLitres: number | null
}

/** Typical small solar pump wire-to-water efficiency — engine policy, used only without a datasheet figure. */
export const ASSUMED_PUMP_EFFICIENCY = { low: 0.3, base: 0.4, high: 0.5 }
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export function solarPumpSize(i: PumpInput): CalcResult<PumpResult> {
  if (!isPositive(i.dailyWaterM3)) return refuse('missing_input', ['dailyWaterM3'], 'Enter how much water you need a day.')
  const staticLift = isPositive(i.staticLiftM) ? i.staticLiftM : null
  const friction = isNonNegative(i.frictionM) && i.frictionM! > 0 ? i.frictionM! : null
  const seasonal = isNonNegative(i.seasonalDropM) && i.seasonalDropM! > 0 ? i.seasonalDropM! : null
  const head = staticLift != null ? staticLift + (friction ?? 0) + (seasonal ?? 0) : (i.totalHeadM ?? 0)
  if (!isPositive(head) || head > 500) return refuse('missing_input', ['staticLiftM'], 'Enter how high the water is lifted (metres), or the total head.')
  if (i.monthlyKwhPerKwp.length !== 12 || !i.monthlyKwhPerKwp.every((v) => isPositive(v))) return refuse('missing_input', ['monthlyKwhPerKwp'], 'Solar data for the site is needed.')
  const assumptions: Assumption[] = []
  const warnings: string[] = []
  let eff = ASSUMED_PUMP_EFFICIENCY
  if (isPositive(i.pumpEfficiency) && i.pumpEfficiency <= 1) eff = { low: i.pumpEfficiency, base: i.pumpEfficiency, high: i.pumpEfficiency }
  else assumptions.push({ id: 'pump.efficiency', description: 'Pump + motor (wire-to-water) efficiency, typical for small solar pumps — use your pump’s datasheet figure if you have it.', value: '30% / 40% / 50%' })
  const ctrl = isPositive(i.controllerEfficiency) && i.controllerEfficiency <= 1 ? i.controllerEfficiency : 1
  if (ctrl < 1) assumptions.push({ id: 'pump.controller', description: `Controller efficiency ${Math.round(ctrl * 100)}% (your figure).`, value: ctrl })

  // ρ·g·V·H in joules → kWh: 1000 kg/m³ × 9.81 m/s² ÷ 3.6e6 J/kWh.
  const hydraulic = (1000 * 9.81 * i.dailyWaterM3 * head) / 3.6e6
  const daily = i.monthlyKwhPerKwp.map((m, k) => m / DAYS[k])
  const worst = daily.indexOf(Math.min(...daily))
  const y = daily[worst]
  const sd = i.monthlySd?.length === 12 && isNonNegative(i.monthlySd[worst]) ? i.monthlySd[worst] / DAYS[worst] : null
  const yLow = sd != null && y - sd > 0 ? y - sd : null
  const elec = { low: hydraulic / (eff.high * ctrl), base: hydraulic / (eff.base * ctrl), high: hydraulic / (eff.low * ctrl) }
  const pvKwp = { low: elec.low / y, base: elec.base / y, high: elec.high / (yLow ?? y) }
  const hasRange = pvKwp.high - pvKwp.low > pvKwp.base * 0.01

  assumptions.push({ id: 'pump.worst_month', description: yLow != null ? 'Sized for the least sunny month of an average year; the upper figure covers that month in a duller-than-usual year (one standard deviation below average).' : 'Sized for the least sunny month of an average year.' })
  assumptions.push({ id: 'pump.pvgis_losses', description: 'Solar yield includes PVGIS’s 14% system losses; a direct-drive pump controller’s losses may differ.' })
  warnings.push('An average-year figure isn’t a guarantee: a duller month, dirty panels or a falling water level can still leave you short — storage and some spare panel capacity help.')
  if (staticLift != null && friction == null) warnings.push('Pipe friction isn’t included — add it from your pipe supplier’s chart; long or narrow pipes can add several metres of head.')
  if (staticLift == null) warnings.push('Using the total head you entered — check it includes pipe friction and the dry-season water level.')

  const flowLpm = isPositive(i.pumpingHours) && i.pumpingHours <= 24 ? (i.dailyWaterM3 * 1000) / (i.pumpingHours * 60) : null
  const panels = isPositive(i.panelWatts) ? { low: Math.ceil((pvKwp.low * 1000) / i.panelWatts), high: Math.ceil((pvKwp.high * 1000) / i.panelWatts) } : null
  const storageLitres = isPositive(i.storageDays) ? i.dailyWaterM3 * 1000 * i.storageDays : null
  return {
    ok: true,
    value: {
      hydraulicKwhPerDay: hydraulic,
      electricalKwhPerDay: elec,
      worstMonth: worst,
      worstDailyKwhPerKwp: y,
      worstDailyKwhPerKwpLow: yLow,
      pvKwp,
      hasRange,
      head: { static: staticLift, friction, seasonal, total: head },
      flowLpm,
      panels,
      storageLitres,
    },
    basis: isPositive(i.pumpEfficiency) ? 'customer_entered' : 'assumed',
    assumptions,
    warnings,
  }
}
