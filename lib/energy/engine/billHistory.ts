import { type CalcResult, refuse } from './result'
import { daysBetween } from './units'
import { compareBills, summariseBill, type BillComparison, type BillInput, type BillSummary } from './bills'

/**
 * Many bills at once. Everything here is arithmetic on the bills given:
 * totals, daily use per bill, what changed between two of them, missing
 * months and unusual ones. Months without a bill are reported as missing,
 * never filled in, and a yearly figure is only given when the bills really
 * cover a year.
 */

export const BILL_HISTORY_POLICY = {
  /** Two periods may differ by this many days and still count as back-to-back. */
  gapToleranceDays: 3,
  /** The same, where a month came from the JPS app: a bill is made some days after the meter is read. */
  appToleranceDays: 14,
  /** Bills covering at least this many of the last 365 days count as "a year". */
  yearMinDays: 335,
  /** A bill this far from the median daily use is pointed out. */
  unusualShare: 0.3,
  /** Unusual bills are only called out with at least this many bills. */
  unusualMinBills: 4,
  /** Bills needed in each season before the two are compared. */
  seasonMinBills: 3,
} as const

export interface HistoryRow extends BillSummary {
  bill: BillInput
  /** YYYY-MM the bill mostly covers (the middle of the period). */
  month: string
}

export interface BillHistoryAnalysis {
  rows: HistoryRow[]
  from: string
  to: string
  billedDays: number
  totalKwh: number
  totalCharges: number
  kwhPerDay: number
  /** Charges ÷ kWh over every bill, fixed charges included. */
  averagePricePerKwh: number | null
  highest: HistoryRow
  lowest: HistoryRow
  gaps: { from: string; to: string; days: number }[]
  overlaps: { a: string; b: string }[]
  duplicatesDropped: number
  estimatedReadings: number
  /** Months that came from the JPS app rather than a bill. */
  fromApp: number
  unusual: { row: HistoryRow; pct: number }[]
  medianKwhPerDay: number
  /** Latest bill against the one before it. */
  latest: BillComparison | null
  /** The last bill against the first. */
  overall: BillComparison | null
  /** Latest bill against the bill a year earlier, if there is one. */
  yearOnYear: { then: HistoryRow; now: HistoryRow; comparison: BillComparison } | null
  /** Real totals for the latest 12 months — only when the bills cover them. */
  year: { kwh: number; charges: number; days: number } | null
  /** Hot months (May–October) against the rest. */
  season: { hot: number; cool: number; hotBills: number; coolBills: number; differencePct: number } | null
  /** "If every month matched your best": a scenario, not a forecast. */
  beatYourBest: { month: string; kwhPerDay: number; kwhSavedPerMonth: number; savedPerMonth: number; pricePerKwh: number } | null
}

const DAY = 86_400_000
const HOT = [5, 6, 7, 8, 9, 10]

function middleMonth(b: BillInput): string {
  const mid = (Date.parse(b.periodStart) + Date.parse(b.periodEnd)) / 2
  return new Date(mid).toISOString().slice(0, 7)
}
function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const perDay = (rows: HistoryRow[]) => rows.reduce((a, r) => a + r.kwh, 0) / rows.reduce((a, r) => a + r.days, 0)

export function analyseBills(input: BillInput[]): CalcResult<BillHistoryAnalysis> {
  if (!input.length) return refuse('missing_input', ['bills'], 'Add at least one bill.')
  const seen = new Set<string>()
  const rows: HistoryRow[] = []
  let duplicatesDropped = 0
  for (const [i, bill] of input.entries()) {
    const s = summariseBill(bill)
    if (!s.ok) return { ...s, fields: s.fields.map((f) => `bills.${i}.${f}`) }
    const key = `${bill.periodStart}|${bill.periodEnd}`
    if (seen.has(key)) {
      duplicatesDropped++
      continue
    }
    seen.add(key)
    rows.push({ ...s.value, bill, month: middleMonth(bill) })
  }
  rows.sort((a, b) => a.bill.periodEnd.localeCompare(b.bill.periodEnd) || a.bill.periodStart.localeCompare(b.bill.periodStart))

  const gaps: BillHistoryAnalysis['gaps'] = []
  const overlaps: BillHistoryAnalysis['overlaps'] = []
  for (let i = 1; i < rows.length; i++) {
    const d = daysBetween(rows[i - 1].bill.periodEnd, rows[i].bill.periodStart)
    const near = rows[i - 1].bill.fromApp || rows[i].bill.fromApp ? BILL_HISTORY_POLICY.appToleranceDays : BILL_HISTORY_POLICY.gapToleranceDays
    if (d > near) gaps.push({ from: rows[i - 1].bill.periodEnd, to: rows[i].bill.periodStart, days: d })
    else if (d < -near) overlaps.push({ a: rows[i - 1].month, b: rows[i].month })
  }

  const totalKwh = rows.reduce((a, r) => a + r.kwh, 0)
  const totalCharges = rows.reduce((a, r) => a + r.bill.currentCharges, 0)
  const billedDays = rows.reduce((a, r) => a + r.days, 0)
  const byUse = [...rows].sort((a, b) => a.kwhPerDay - b.kwhPerDay)
  const med = median(rows.map((r) => r.kwhPerDay))
  const last = rows[rows.length - 1]

  const cmp = (a: HistoryRow, b: HistoryRow) => {
    const c = compareBills(a.bill, b.bill)
    return c.ok ? c.value : null
  }
  const target = Date.parse(last.bill.periodEnd) - 365 * DAY
  const then = rows.find((r) => r !== last && Math.abs(Date.parse(r.bill.periodEnd) - target) <= 16 * DAY)
  const yoy = then ? cmp(then, last) : null

  // A year only from bills that end inside it and don't overlap — no scaling up.
  const yearRows = rows.filter((r) => Date.parse(r.bill.periodEnd) > target)
  const yearDays = yearRows.reduce((a, r) => a + r.days, 0)
  const year =
    !overlaps.length && yearDays >= BILL_HISTORY_POLICY.yearMinDays && yearDays <= 400
      ? { kwh: yearRows.reduce((a, r) => a + r.kwh, 0), charges: yearRows.reduce((a, r) => a + r.bill.currentCharges, 0), days: yearDays }
      : null

  const hot = rows.filter((r) => HOT.includes(Number(r.month.slice(5))))
  const cool = rows.filter((r) => !HOT.includes(Number(r.month.slice(5))))
  const n = BILL_HISTORY_POLICY.seasonMinBills
  const season =
    hot.length >= n && cool.length >= n && perDay(cool) > 0
      ? { hot: perDay(hot), cool: perDay(cool), hotBills: hot.length, coolBills: cool.length, differencePct: (perDay(hot) / perDay(cool) - 1) * 100 }
      : null

  // Best month among actual readings: an estimated one may simply be under-read.
  const actual = byUse.filter((r) => r.bill.readingType !== 'estimated' && r.kwh > 0)
  const best = actual[0]
  const avgPerDay = totalKwh / billedDays
  const price = last.averageVariablePrice
  const saved = best ? (avgPerDay - best.kwhPerDay) * 30 : 0
  const beatYourBest = rows.length >= 3 && best && price != null && saved > 0 ? { month: best.month, kwhPerDay: best.kwhPerDay, kwhSavedPerMonth: saved, savedPerMonth: saved * price, pricePerKwh: price } : null

  const warnings: string[] = []
  const estimatedReadings = rows.filter((r) => r.bill.readingType === 'estimated').length
  if (estimatedReadings) warnings.push(`${estimatedReadings} of these bills used an estimated reading, so use may be shown in the wrong month.`)
  const fromApp = rows.filter((r) => r.bill.fromApp).length
  if (fromApp) warnings.push(`${fromApp === rows.length ? 'These months' : `${fromApp} of these months`} came from the JPS app. Dates are when each bill was made, and amounts may include an old balance or credit.`)
  if (gaps.length) warnings.push('Some months are missing; totals cover only the bills given.')
  if (overlaps.length) warnings.push('Some bills overlap in dates — check them, because the shared days are counted twice.')

  return {
    ok: true,
    value: {
      rows,
      from: rows.reduce((a, r) => (r.bill.periodStart < a ? r.bill.periodStart : a), rows[0].bill.periodStart),
      to: last.bill.periodEnd,
      billedDays,
      totalKwh,
      totalCharges,
      kwhPerDay: avgPerDay,
      averagePricePerKwh: totalKwh > 0 ? totalCharges / totalKwh : null,
      highest: byUse[byUse.length - 1],
      lowest: byUse[0],
      gaps,
      overlaps,
      duplicatesDropped,
      estimatedReadings,
      fromApp,
      unusual:
        rows.length >= BILL_HISTORY_POLICY.unusualMinBills && med > 0
          ? rows.map((row) => ({ row, pct: (row.kwhPerDay / med - 1) * 100 })).filter((u) => Math.abs(u.pct) >= BILL_HISTORY_POLICY.unusualShare * 100)
          : [],
      medianKwhPerDay: med,
      latest: rows.length > 1 ? cmp(rows[rows.length - 2], last) : null,
      overall: rows.length > 2 ? cmp(rows[0], last) : null,
      yearOnYear: then && yoy ? { then, now: last, comparison: yoy } : null,
      year,
      season,
      beatYourBest,
    },
    basis: 'customer_entered',
    assumptions: [
      { id: 'bill_history.year', description: `A yearly total is only shown when the bills cover at least ${BILL_HISTORY_POLICY.yearMinDays} days of the last year.` },
      { id: 'bill_history.unusual', description: 'A bill 30% or more from your middle month is pointed out.', value: 0.3 },
    ],
    warnings,
  }
}
