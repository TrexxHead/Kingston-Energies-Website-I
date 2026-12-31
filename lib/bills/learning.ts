import type { BillFigures, ReadOutcome } from './savedBill'

/**
 * What the system learns from bills (pure part). Each bill becomes a rounded
 * observation with nothing that names a person; patterns are only ever shown
 * for groups of at least MIN_HOUSEHOLDS homes, as medians, with the sample
 * size. They are supporting evidence for Jordyn and for staff — they never
 * replace an approved tariff or change a customer's own figures.
 */

export const MIN_HOUSEHOLDS = 8
/** Corrections needed before the reader is told a field is often misread. */
export const MIN_READS = 20
export const HINT_SHARE = 0.15

export interface Observation {
  household: string
  month: string
  kwhPerDay: number
  pricePerKwh: number
  fuelRatePerKwh: number | null
  readingType: string
  parish: string | null
  people: string | null
}

const round = (v: number, step: number) => Math.round(v / step) * step
const days = (b: BillFigures) => (Date.parse(b.periodEnd) - Date.parse(b.periodStart)) / 86_400_000

/** Null when the bill can't teach anything reliable (no use, or an implausible price). */
export function observationFrom(b: BillFigures, ctx: { household: string; parish?: string | null; people?: string | null }): Observation | null {
  const d = days(b)
  if (!(b.kwh > 0) || !(d >= 20)) return null
  const price = b.currentCharges / b.kwh
  const perDay = b.kwh / d
  if (price < 10 || price > 200 || perDay < 0.3 || perDay > 200) return null
  const mid = new Date((Date.parse(b.periodStart) + Date.parse(b.periodEnd)) / 2).toISOString().slice(0, 7)
  return {
    household: ctx.household,
    month: mid,
    kwhPerDay: Number(round(perDay, 0.5).toFixed(1)),
    pricePerKwh: Number(round(price, 0.5).toFixed(1)),
    fuelRatePerKwh: b.fuelRatePerKwh != null && b.fuelRatePerKwh > 0 ? Number(b.fuelRatePerKwh.toFixed(2)) : null,
    readingType: b.readingType,
    parish: ctx.parish ?? null,
    people: ctx.people ?? null,
  }
}

export function quantile(v: number[], q: number): number {
  const s = [...v].sort((a, b) => a - b)
  const i = (s.length - 1) * q
  const lo = Math.floor(i)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo)
}

export interface UsePattern {
  homes: number
  kwhPerDay: { low: number; middle: number; high: number }
}
export interface BillPatterns {
  homes: number
  bills: number
  all: UsePattern | null
  byParish: Record<string, UsePattern>
  byPeople: Record<string, UsePattern>
  /** Median J$/kWh (whole bill) and fuel rate, newest month first. */
  prices: { month: string; homes: number; pricePerKwh: number; fuelRatePerKwh: number | null }[]
  estimatedShare: number | null
}

/** One value per home first, so a home with 24 bills doesn't count 24 times. */
function use(rows: Observation[]): UsePattern | null {
  const homes = new Map<string, number[]>()
  for (const r of rows) homes.set(r.household, [...(homes.get(r.household) ?? []), r.kwhPerDay])
  if (homes.size < MIN_HOUSEHOLDS) return null
  const each = [...homes.values()].map((v) => quantile(v, 0.5))
  return { homes: homes.size, kwhPerDay: { low: quantile(each, 0.25), middle: quantile(each, 0.5), high: quantile(each, 0.75) } }
}
const homesIn = (rows: Observation[]) => new Set(rows.map((r) => r.household)).size

export function summarisePatterns(rows: Observation[]): BillPatterns {
  const group = (key: 'parish' | 'people') => {
    const out: Record<string, UsePattern> = {}
    for (const k of new Set(rows.map((r) => r[key]).filter((x): x is string => !!x))) {
      const u = use(rows.filter((r) => r[key] === k))
      if (u) out[k] = u
    }
    return out
  }
  const prices = [...new Set(rows.map((r) => r.month))]
    .sort()
    .reverse()
    .flatMap((month) => {
      const m = rows.filter((r) => r.month === month)
      if (homesIn(m) < MIN_HOUSEHOLDS) return []
      const fuel = m.filter((r) => r.fuelRatePerKwh != null)
      return [{ month, homes: homesIn(m), pricePerKwh: quantile(m.map((r) => r.pricePerKwh), 0.5), fuelRatePerKwh: homesIn(fuel) >= MIN_HOUSEHOLDS ? quantile(fuel.map((r) => r.fuelRatePerKwh as number), 0.5) : null }]
    })
    .slice(0, 12)
  const homes = homesIn(rows)
  return {
    homes,
    bills: rows.length,
    all: use(rows),
    byParish: group('parish'),
    byPeople: group('people'),
    prices,
    estimatedShare: homes >= MIN_HOUSEHOLDS ? rows.filter((r) => r.readingType === 'estimated').length / rows.length : null,
  }
}

const FIELD_WORDS: Record<string, string> = {
  periodStart: 'the first day of the billing period',
  periodEnd: 'the last day of the billing period',
  kwh: 'the kWh used (not a meter reading)',
  readingType: 'whether the reading is actual or estimated',
  currentCharges: 'current charges (this period only, not the amount due)',
  fixedCharges: 'the customer charge',
}

export interface ReadStat {
  field: string
  confidence: string
  outcome: string
  count: number
}
export interface FieldAccuracy {
  field: string
  label: string
  reads: number
  corrected: number
  missed: number
  errorShare: number
  /** Corrections on figures the reader said it was sure of. */
  sureButWrong: number
}

export function readAccuracy(stats: ReadStat[]): FieldAccuracy[] {
  return Object.keys(FIELD_WORDS).map((field) => {
    const s = stats.filter((x) => x.field === field)
    const sum = (f: (x: ReadStat) => boolean) => s.filter(f).reduce((a, x) => a + x.count, 0)
    const reads = sum(() => true)
    const corrected = sum((x) => x.outcome === 'corrected')
    const missed = sum((x) => x.outcome === 'missed')
    return { field, label: FIELD_WORDS[field], reads, corrected, missed, errorShare: reads ? (corrected + missed) / reads : 0, sureButWrong: sum((x) => x.outcome === 'corrected' && x.confidence === 'high') }
  })
}

/** Extra line for the bill-reading prompt: the figures customers most often had to fix. */
export function readingHint(stats: ReadStat[]): string {
  const weak = readAccuracy(stats).filter((a) => a.reads >= MIN_READS && a.errorShare >= HINT_SHARE)
  if (!weak.length) return ''
  return `\n- Customers have often had to correct these on past bills, so check them twice and lower the confidence if there is any doubt: ${weak.map((w) => w.label).join('; ')}.`
}

/** Count what happened to each figure the reader gave. */
export function outcomesOf(read: Partial<Record<ReadOutcome['field'], { value: unknown; confidence: 'high' | 'medium' | 'low' }>>, final: BillFigures): ReadOutcome[] {
  const out: ReadOutcome[] = []
  for (const [field, r] of Object.entries(read) as [ReadOutcome['field'], { value: unknown; confidence: 'high' | 'medium' | 'low' }][]) {
    const v = final[field]
    if (r.value == null && v == null) continue
    out.push({ field, confidence: r.confidence, outcome: r.value == null ? 'missed' : r.value === v ? 'kept' : 'corrected' })
  }
  return out
}
