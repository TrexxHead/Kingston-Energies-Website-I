import { type CalcResult, type Assumption, refuse, isPositive, isNonNegative } from './result'
import { daysBetween } from './units'

/**
 * Bill period comparison. Explains what changed between two bills by
 * splitting the change in CURRENT charges into four effects that sum
 * exactly to the total change:
 *
 *   period      — more or fewer billing days at the old daily use and price
 *   consumption — a change in kWh per day, at the old price
 *   price       — a change in the average variable price per kWh
 *   fixed       — a change in fixed (customer) charges
 *
 * Arrears and credits are carried separately: they change the amount due,
 * never the consumption story. Estimated readings are flagged — a large
 * swing after an estimate is often a catch-up, not new consumption.
 * Nothing here concludes that a meter or a bill is wrong.
 */

export type ReadingType = 'actual' | 'estimated' | 'unknown'

export interface BillInput {
  /** ISO date the period starts (inclusive). */
  periodStart: string
  /** ISO date the period ends (exclusive — the next period's start). */
  periodEnd: string
  kwh: number
  readingType: ReadingType
  /** Charges for THIS period only — excludes arrears, credits and payments. */
  currentCharges: number
  /** Fixed charges inside currentCharges (customer charge), if itemised. */
  fixedCharges?: number
  arrears?: number
  credits?: number
  /** From the JPS app's list: the dates are when bills were made, so they can sit days away from the meter-reading dates. */
  fromApp?: boolean
}

export interface BillComparison {
  previous: BillSummary
  current: BillSummary
  currentChargesChange: number
  effects: { period: number; consumption: number; price: number; fixed: number }
  amountDueChange: { currentCharges: number; arrears: number; credits: number; total: number }
  kwhPerDayChangePct: number | null
  flags: string[]
}

export interface BillSummary {
  days: number
  kwh: number
  kwhPerDay: number
  variableCharges: number
  averageVariablePrice: number | null
  fixedCharges: number
  fixedKnown: boolean
  amountDue: number
}

export function summariseBill(b: BillInput): CalcResult<BillSummary> {
  const days = daysBetween(b.periodStart, b.periodEnd)
  if (!Number.isFinite(days) || days <= 0) return refuse('invalid_input', ['periodStart', 'periodEnd'], 'The billing period end must be after its start.')
  if (days > 62) return refuse('invalid_input', ['periodEnd'], 'A billing period over 62 days needs to be split before comparison.')
  if (!isNonNegative(b.kwh)) return refuse('missing_input', ['kwh'], 'Enter the kWh billed for this period.')
  if (!isNonNegative(b.currentCharges)) return refuse('missing_input', ['currentCharges'], 'Enter the current charges for this period.')
  const fixedKnown = isNonNegative(b.fixedCharges)
  const fixed = fixedKnown ? (b.fixedCharges as number) : 0
  if (fixed > b.currentCharges) return refuse('invalid_input', ['fixedCharges'], 'Fixed charges cannot exceed the current charges.')
  const variable = b.currentCharges - fixed
  return {
    ok: true,
    value: {
      days,
      kwh: b.kwh,
      kwhPerDay: b.kwh / days,
      variableCharges: variable,
      averageVariablePrice: b.kwh > 0 ? variable / b.kwh : null,
      fixedCharges: fixed,
      fixedKnown,
      amountDue: b.currentCharges + (b.arrears ?? 0) - (b.credits ?? 0),
    },
    basis: b.readingType === 'actual' ? 'manufacturer' : 'customer_entered',
    assumptions: [],
    warnings: [],
  }
}

export function compareBills(previous: BillInput, current: BillInput): CalcResult<BillComparison> {
  const p = summariseBill(previous)
  if (!p.ok) return { ...p, fields: p.fields.map((f) => `previous.${f}`) }
  const c = summariseBill(current)
  if (!c.ok) return { ...c, fields: c.fields.map((f) => `current.${f}`) }
  const P = p.value
  const C = c.value
  if (P.averageVariablePrice == null || !isPositive(P.kwh)) {
    return refuse('invalid_input', ['previous.kwh'], 'The earlier bill has no kWh, so a price-versus-use split is not possible.')
  }

  const assumptions: Assumption[] = []
  const flags: string[] = []
  const priceP = P.averageVariablePrice
  const priceC = C.averageVariablePrice ?? priceP

  const period = (C.days - P.days) * P.kwhPerDay * priceP
  const consumption = C.days * (C.kwhPerDay - P.kwhPerDay) * priceP
  const price = C.kwh * (priceC - priceP)
  const fixed = C.fixedCharges - P.fixedCharges

  if (!P.fixedKnown || !C.fixedKnown) {
    flags.push('Fixed charges are not itemised on both bills, so any change in them is included in the price effect.')
  }
  if (previous.readingType !== 'actual' || current.readingType !== 'actual') {
    flags.push('At least one reading is estimated or unconfirmed. A swing after an estimated reading is often a catch-up to an actual reading rather than new usage.')
  }
  if (previous.periodEnd !== current.periodStart) {
    flags.push('The two billing periods are not back-to-back, so seasonal differences may contribute.')
  }
  const arrearsChange = (current.arrears ?? 0) - (previous.arrears ?? 0)
  const creditsChange = (current.credits ?? 0) - (previous.credits ?? 0)
  if ((current.arrears ?? 0) > 0) {
    flags.push('This bill includes an unpaid balance from earlier. It raises the amount due but is not new consumption.')
  }
  if (Math.abs(C.days - P.days) >= 3) {
    flags.push(`This period is ${C.days} days versus ${P.days} — compare kWh per day, not the monthly total.`)
  }

  return {
    ok: true,
    value: {
      previous: P,
      current: C,
      currentChargesChange: current.currentCharges - previous.currentCharges,
      effects: { period, consumption, price, fixed },
      amountDueChange: {
        currentCharges: current.currentCharges - previous.currentCharges,
        arrears: arrearsChange,
        credits: -creditsChange,
        total: C.amountDue - P.amountDue,
      },
      kwhPerDayChangePct: P.kwhPerDay > 0 ? ((C.kwhPerDay - P.kwhPerDay) / P.kwhPerDay) * 100 : null,
      flags,
    },
    basis: previous.readingType === 'actual' && current.readingType === 'actual' ? 'manufacturer' : 'customer_entered',
    assumptions,
    warnings: [],
  }
}

/**
 * Reconcile a modelled daily energy figure with a bill. The unexplained
 * difference is reported as such — never assigned to an appliance.
 */
export function reconcileWithBill(modelledKwhPerDay: { low: number; base: number; high: number }, bill: BillInput): CalcResult<{
  billedKwhPerDay: number
  unexplainedKwhPerDay: number
  withinModelRange: boolean
}> {
  const s = summariseBill(bill)
  if (!s.ok) return s
  const billed = s.value.kwhPerDay
  return {
    ok: true,
    value: {
      billedKwhPerDay: billed,
      unexplainedKwhPerDay: billed - modelledKwhPerDay.base,
      withinModelRange: billed >= modelledKwhPerDay.low && billed <= modelledKwhPerDay.high,
    },
    basis: s.basis,
    assumptions: [],
    warnings: bill.readingType === 'actual' ? [] : ['The bill reading is estimated, so the comparison is approximate.'],
  }
}

/**
 * "Your equipment explains 242 of 300 kWh — 58 kWh unexplained" (audit §8.6).
 * Compares the equipment list's daily energy with the bill. The gap is
 * reported as a gap with practical places to look — it is never assigned to
 * an appliance, and a list that over-explains the bill is said to be too high.
 */
export const RECONCILE_MATCH_BAND = 0.1

export interface UsageDevice {
  name: string
  kwhPerDay: { low: number; base: number; high: number }
}

export interface UsageExplanation {
  days: number
  billedKwh: number
  explainedKwh: number
  explainedRangeKwh: { low: number; high: number }
  unexplainedKwh: number
  explainedShare: number
  status: 'gap' | 'matches' | 'over'
  top: { name: string; kwh: number; shareOfBill: number }[]
  missing: string[]
  hints: string[]
}

export function explainUsage(devices: UsageDevice[], bill: BillInput, unresolved: string[] = []): CalcResult<UsageExplanation> {
  const s = summariseBill(bill)
  if (!s.ok) return s
  if (!(s.value.kwh > 0)) return refuse('missing_input', ['kwh'], 'The bill shows no kWh to explain.')
  const d = s.value.days
  const sum = (k: 'low' | 'base' | 'high') => devices.reduce((a, x) => a + x.kwhPerDay[k], 0) * d
  const explained = sum('base')
  const billed = s.value.kwh
  const share = explained / billed
  const status: UsageExplanation['status'] = Math.abs(share - 1) <= RECONCILE_MATCH_BAND ? 'matches' : share < 1 ? 'gap' : 'over'
  const top = [...devices]
    .map((x) => ({ name: x.name, kwh: x.kwhPerDay.base * d, shareOfBill: (x.kwhPerDay.base * d) / billed }))
    .sort((a, b) => b.kwh - a.kwh)
    .slice(0, 3)
  const names = devices.map((x) => x.name.toLowerCase()).join(' ')
  const hints: string[] = []
  if (status === 'gap') {
    if (unresolved.length) hints.push(`${unresolved.join(', ')} ${unresolved.length > 1 ? 'have' : 'has'} no usage figure yet, so ${unresolved.length > 1 ? 'they count' : 'it counts'} as zero.`)
    if (!/(water|heater|shower)/.test(names)) hints.push('Water heaters and electric showers are often missing from lists — and use a lot.')
    if (!/(a\/c|ac\b|air con)/.test(names)) hints.push('An air conditioner, even one used a few hours a night, can account for a large share.')
    hints.push('Check hours: things left on longer than you think (fans overnight, a TV on standby, an outside light).')
    hints.push('Old fridges and freezers with worn door seals run far more than their label suggests — a plug-in meter settles it.')
  }
  if (status === 'over') {
    hints.push('Your list uses more than the bill. Hours per day are the usual cause — or a label’s maximum watts entered as the everyday figure.')
    if (bill.readingType !== 'actual') hints.push('This bill’s reading may be an estimate; compare with a bill from an actual reading.')
  }
  return {
    ok: true,
    value: {
      days: d,
      billedKwh: billed,
      explainedKwh: explained,
      explainedRangeKwh: { low: sum('low'), high: sum('high') },
      unexplainedKwh: billed - explained,
      explainedShare: share,
      status,
      top,
      missing: unresolved,
      hints,
    },
    basis: s.basis,
    assumptions: [{ id: 'reconcile.match_band', description: 'Within 10% of the billed energy counts as explained.', value: '±10%' }],
    warnings: bill.readingType === 'actual' ? [] : ['The bill reading may be estimated, so the comparison is approximate.'],
  }
}
