import type { BillFigures } from './savedBill'

/**
 * Months read from a screenshot of the JPS app's Billing list. The app shows
 * when each bill was made, the kWh and the amount, and nothing else: no
 * meter-reading dates, no reading type, no split of the charges. So a month
 * here starts on the date of the bill before it, and the oldest one in a set
 * has no start until something older is added. Nothing missing is filled in.
 */

/** One "Bill Generated" row as printed. Year is null when the app cut it off. */
export interface AppRow {
  day: number | null
  month: number | null
  year: number | null
  kwh: number | null
  amount: number | null
}
export interface AppBill {
  billedOn: string
  kwh: number
  /** Null when the app cut the figure off. */
  amount: number | null
  yearWorkedOut: boolean
}

const DAY = 86_400_000
const iso = (y: number, m: number, d: number): string | null => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}

/** Rows as listed (newest first) → dated months. A missing year is worked out from the order of the list. */
export function appBills(rows: AppRow[], today: string): { bills: AppBill[]; checks: string[] } {
  const bills: AppBill[] = []
  let dropped = 0
  // Without any year in view the newest row is taken as the latest it could be; a year further down the list pins the ones above it.
  const known = rows.findIndex((r) => r.year != null && r.day != null && r.month != null)
  const dates: (string | null)[] = rows.map(() => null)
  const max = (a: string) => (a > today ? null : a)
  if (known >= 0) {
    dates[known] = max(iso(rows[known].year!, rows[known].month!, rows[known].day!) ?? '9')
    let after = dates[known]
    for (let i = known - 1; i >= 0; i--) {
      const r = rows[i]
      if (!after || r.day == null || r.month == null) continue
      const y = Number(after.slice(0, 4))
      const d = [y, y + 1].map((v) => iso(v, r.month!, r.day!)).find((v) => v && v > after!) ?? null
      dates[i] = d && max(d)
      after = dates[i] ?? after
    }
  }
  let before = known >= 0 ? dates[known] : null
  for (let i = known + 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.day == null || r.month == null) continue
    const limit = before ?? today
    const y = Number(limit.slice(0, 4))
    const given = r.year != null ? iso(r.year, r.month, r.day) : null
    const d = given ?? [y, y - 1].map((v) => iso(v, r.month!, r.day!)).find((v) => v && (before ? v < before : v <= today)) ?? null
    dates[i] = d && max(d)
    before = dates[i] ?? before
  }
  rows.forEach((r, i) => {
    const billedOn = dates[i]
    if (!billedOn || r.kwh == null || !(r.kwh >= 0 && r.kwh < 5_000_000)) return void dropped++
    bills.push({ billedOn, kwh: r.kwh, amount: r.amount != null && r.amount >= 0 && r.amount <= 100_000_000 ? r.amount : null, yearWorkedOut: r.year == null })
  })
  const checks: string[] = []
  if (bills.some((b) => b.yearWorkedOut)) checks.push(known >= 0 ? 'The app cut off some years, so they’re worked out from the order of the list.' : 'The app cut the years off. These are taken as your most recent months, so check the dates.')
  if (dropped) checks.push(`${dropped} row${dropped === 1 ? '' : 's'} couldn’t be read clearly and ${dropped === 1 ? 'was' : 'were'} left out.`)
  return { bills, checks }
}

/** The app bills monthly; a longer jump means a month isn't in the pictures. */
const LONGEST = 45

/** Give each month its start (the bill before it) across every screenshot added. Same bill twice → once. */
export function linkAppBills<T extends { billedOn: string; kwh: number }>(all: T[]): Map<T, { start: string | null; repeat: boolean }> {
  const out = new Map<T, { start: string | null; repeat: boolean }>()
  const sorted = [...all].sort((a, b) => a.billedOn.localeCompare(b.billedOn))
  let prev: T | null = null
  for (const b of sorted) {
    if (prev && prev.billedOn === b.billedOn && prev.kwh === b.kwh) {
      out.set(b, { start: out.get(prev)!.start, repeat: true })
      continue
    }
    const gap = prev ? (Date.parse(b.billedOn) - Date.parse(prev.billedOn)) / DAY : 0
    out.set(b, { start: prev && gap > 0 && gap <= LONGEST ? prev.billedOn : null, repeat: false })
    prev = b
  }
  return out
}

/** A bill itself always beats the app's line for the same month. */
export function preferBills<T extends Pick<BillFigures, 'periodStart' | 'periodEnd' | 'kwh' | 'source'>>(bills: T[]): T[] {
  const real = bills.filter((b) => b.source !== 'app')
  const seen: T[] = []
  return bills.filter((b) => {
    if (b.source !== 'app') return true
    const [s, e] = [Date.parse(b.periodStart), Date.parse(b.periodEnd)]
    const same = (o: T, share: number) => Math.min(e, Date.parse(o.periodEnd)) - Math.max(s, Date.parse(o.periodStart)) > share * (e - s)
    if (real.some((o) => same(o, 0.5)) || seen.some((o) => same(o, 0.5))) return false
    seen.push(b)
    return true
  })
}
