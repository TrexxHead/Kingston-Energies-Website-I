import { type CalcResult, type Assumption, refuse, isPositive } from './result'
import { generatorFuel, type FuelPoint, type GeneratorResult } from './farm'
import { BATTERY_ROUND_TRIP } from './solar'

/**
 * A generator over a year (audit §19.1): how it's actually used, a load
 * that can vary through each run, and only the costs the visitor enters —
 * fuel, servicing, other maintenance and wear (purchase price over its
 * life in running hours). Anything not entered is listed as not included,
 * never filled in.
 *
 * Compared with:
 *  - a battery recharged from the grid after each outage (needs the grid
 *    price; the battery's own cost only if a quote is entered), and
 *  - a hybrid: a battery runs the load and the generator only runs at its
 *    most fuel-efficient manual figure to recharge it.
 * Battery round trip is the engine's existing policy figure (solar.ts), stated wherever used.
 */

export interface LoadStep {
  kw: number
  hours: number
}

export interface GeneratorAnnualInput {
  ratedKw: number
  points: FuelPoint[]
  /** The load through one run (a day, or one outage). One step = a steady load. */
  steps: LoadStep[]
  /** Runs a year: 365 for every day, or outages a month × 12. */
  runsPerYear: number
  fuelPricePerL?: number
  serviceIntervalHours?: number
  costPerService?: number
  otherMaintenancePerYear?: number
  purchasePrice?: number
  lifeHours?: number
  /** J$ per kWh to recharge a battery from the grid after an outage. */
  gridPricePerKwh?: number
  batteryPrice?: number
  batteryLifeYears?: number
}

export interface StepResult extends LoadStep {
  fuel: GeneratorResult
}

export interface CostLine {
  fuel: number | null
  servicing: number | null
  maintenance: number | null
  wear: number | null
  battery: number | null
  grid: number | null
  /** Sum of the parts that are known. */
  known: number
  missing: string[]
}

export interface GeneratorAnnual {
  steps: StepResult[]
  hoursPerRun: number
  kwhPerRun: number
  peakKw: number
  runHoursPerYear: number
  kwhPerYear: number
  litresPerYear: number
  /** True when any step is below the lowest manual figure (fuel is an upper bound). */
  atLeast: boolean
  generator: CostLine
  costPerKwh: number | null
  battery: { usableKwh: number; peakKw: number; cost: CostLine }
  hybrid: { genHoursPerYear: number; litresPerYear: number; chargeLoadFraction: number; cost: CostLine }
}

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0)

export function generatorAnnual(i: GeneratorAnnualInput): CalcResult<GeneratorAnnual> {
  const steps = i.steps.filter((s) => isPositive(s.kw) && isPositive(s.hours))
  if (!steps.length) return refuse('missing_input', ['steps'], 'Enter the load (kW) and how many hours it runs.')
  if (!isPositive(i.runsPerYear)) return refuse('missing_input', ['runsPerYear'], 'Enter how often it runs — hours a day, or outages a month.')
  const hoursPerRun = steps.reduce((a, s) => a + s.hours, 0)
  if (hoursPerRun > 24) return refuse('invalid_input', ['steps'], `That’s ${Math.round(hoursPerRun)} hours in one run — a day has 24. For longer outages, count a day at a time.`)

  const results: StepResult[] = []
  for (const st of steps) {
    const r = generatorFuel({ ratedKw: i.ratedKw, points: i.points, averageLoadKw: st.kw, fuelPricePerL: i.fuelPricePerL })
    if (!r.ok) return r
    results.push({ ...st, fuel: r.value })
  }
  const assumptions: Assumption[] = []
  const warnings: string[] = []

  const litresPerRun = results.reduce((a, s) => a + s.fuel.litresPerHour * s.hours, 0)
  const kwhPerRun = results.reduce((a, s) => a + s.kw * s.hours, 0)
  const peakKw = Math.max(...results.map((s) => s.kw))
  const runHoursPerYear = hoursPerRun * i.runsPerYear
  const kwhPerYear = kwhPerRun * i.runsPerYear
  const litresPerYear = litresPerRun * i.runsPerYear
  const price = isPositive(i.fuelPricePerL) ? i.fuelPricePerL : null

  const servicePerHour = isPositive(i.serviceIntervalHours) && isPositive(i.costPerService) ? i.costPerService / i.serviceIntervalHours : null
  const wearPerHour = isPositive(i.purchasePrice) && isPositive(i.lifeHours) ? i.purchasePrice / i.lifeHours : null
  const maint = isPositive(i.otherMaintenancePerYear) ? i.otherMaintenancePerYear : null

  const genLine = (hours: number, litres: number): CostLine => {
    const fuel = price != null ? litres * price : null
    const servicing = servicePerHour != null ? servicePerHour * hours : null
    const wear = wearPerHour != null ? wearPerHour * hours : null
    const missing: string[] = []
    if (fuel == null) missing.push('fuel price')
    if (servicing == null) missing.push('oil and servicing')
    if (maint == null) missing.push('other maintenance')
    if (wear == null) missing.push('wear (purchase price over its life)')
    return { fuel, servicing, maintenance: maint, wear, battery: null, grid: null, known: sum([fuel, servicing, maint, wear]), missing }
  }
  const generator = genLine(runHoursPerYear, litresPerYear)

  // Battery: usable energy for one run, delivered through the inverter (discharge side of the round trip).
  const usableKwh = kwhPerRun / Math.sqrt(BATTERY_ROUND_TRIP)
  const batteryPerYear = isPositive(i.batteryPrice) && isPositive(i.batteryLifeYears) ? i.batteryPrice / i.batteryLifeYears : null
  const grid = isPositive(i.gridPricePerKwh) ? (kwhPerYear / BATTERY_ROUND_TRIP) * i.gridPricePerKwh : null
  const batteryMissing: string[] = []
  if (grid == null) batteryMissing.push('grid price to recharge it')
  if (batteryPerYear == null) batteryMissing.push('battery price and life')
  const battery = { usableKwh, peakKw, cost: { fuel: null, servicing: null, maintenance: null, wear: null, battery: batteryPerYear, grid, known: sum([batteryPerYear, grid]), missing: batteryMissing } as CostLine }

  // Hybrid: the generator charges the battery at its best manual figure.
  const best = i.points
    .filter((p) => p.loadFraction > 0 && p.loadFraction <= 1 && isPositive(p.litresPerHour))
    .map((p) => ({ f: p.loadFraction, kwhPerL: (p.loadFraction * i.ratedKw) / p.litresPerHour }))
    .sort((a, b) => b.kwhPerL - a.kwhPerL)[0]
  const chargeKwh = kwhPerYear / BATTERY_ROUND_TRIP
  const hybridHours = best ? chargeKwh / (best.f * i.ratedKw) : 0
  const hybridLitres = best ? chargeKwh / best.kwhPerL : 0
  const hl = genLine(hybridHours, hybridLitres)
  const hybrid = { genHoursPerYear: hybridHours, litresPerYear: hybridLitres, chargeLoadFraction: best?.f ?? 0, cost: { ...hl, battery: batteryPerYear, known: hl.known + (batteryPerYear ?? 0), missing: [...hl.missing, ...(batteryPerYear == null ? ['battery price and life'] : [])] } }

  assumptions.push({ id: 'gen.annual', description: `${Math.round(runHoursPerYear).toLocaleString('en-JM')} running hours a year from what you entered.` })
  assumptions.push({ id: 'gen.battery_round_trip', description: `Battery and inverter round trip taken as ${BATTERY_ROUND_TRIP * 100}% (typical lithium) — your system’s figure may differ.`, value: BATTERY_ROUND_TRIP })
  if (best) assumptions.push({ id: 'gen.hybrid_best', description: `Hybrid: the generator runs only to recharge the battery, at ${Math.round(best.f * 100)}% load — its most fuel-efficient manual figure.` })
  if (results.some((s) => s.fuel.method === 'above_highest')) warnings.push('Part of the load is above the highest manual figure, so its fuel use is extended beyond the manual.')
  if (results.some((s) => s.fuel.atLeast)) warnings.push('Part of the load is below the lowest manual figure; fuel use there is an upper bound.')

  return {
    ok: true,
    value: {
      steps: results,
      hoursPerRun,
      kwhPerRun,
      peakKw,
      runHoursPerYear,
      kwhPerYear,
      litresPerYear,
      atLeast: results.some((s) => s.fuel.atLeast),
      generator,
      costPerKwh: generator.fuel != null && kwhPerYear > 0 ? generator.known / kwhPerYear : null,
      battery,
      hybrid,
    },
    basis: 'manufacturer',
    assumptions,
    warnings,
  }
}
