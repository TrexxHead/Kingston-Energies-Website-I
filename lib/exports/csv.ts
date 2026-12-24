import type { LoanDetailResult, ScheduleRow, InvestmentMetrics, InvestmentResult } from '@/lib/energy/engine/finance'

/**
 * Downloads built from the same figures the page shows (audit KE-025:
 * export matches visible results). The visible tables and the CSV both call
 * these helpers, so a figure can't be worked out one way on screen and
 * another way in the file.
 */

export type Cell = string | number | null | undefined
const q = (c: Cell) => {
  const s = c == null ? '' : typeof c === 'number' ? (Number.isInteger(c) ? String(c) : c.toFixed(2)) : c
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function toCsv(rows: Cell[][]): string {
  return rows.map((r) => r.map(q).join(',')).join('\n')
}

/** Parse what toCsv wrote (quoted cells, doubled quotes) — for tests and re-imports. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') inQ = false
      else cell += ch
    } else if (ch === '"') inQ = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      out.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  out.push(row)
  return out
}

/** Round to whole J$ as the page shows money. */
export const jmd = (v: number) => Math.round(v)

export interface LoanYearRow {
  year: number
  /** Loan payment + fees + insurance — the page's "You pay". */
  youPay: number
  interest: number
  principal: number
  feesAndInsurance: number
  /** Still owed at the end of the year. */
  balance: number
}

/** The visible year-by-year table. */
export function loanYearRows(schedule: ScheduleRow[]): LoanYearRow[] {
  const out: LoanYearRow[] = []
  for (let y = 0; y * 12 < schedule.length; y++) {
    const rows = schedule.slice(y * 12, y * 12 + 12)
    const s = (k: 'payment' | 'interest' | 'principal' | 'fees' | 'insurance') => rows.reduce((a, r) => a + r[k], 0)
    out.push({ year: y + 1, youPay: s('payment') + s('fees') + s('insurance'), interest: s('interest'), principal: s('principal'), feesAndInsurance: s('fees') + s('insurance'), balance: rows[rows.length - 1].balance })
  }
  return out
}

/** The loan schedule download: the headline figures, every month, the totals, and the same year rows as the page. */
export function loanScheduleCsv(v: LoanDetailResult, deposit: number): string {
  const rows: Cell[][] = [
    ['Loan schedule — an estimate, not lender-approved terms'],
    ['Each month (J$)', jmd(v.monthlyOutgoing)],
    ['You borrow (J$)', jmd(v.borrowed)],
    ['Interest (J$)', jmd(v.totalInterest)],
    ['Fees & insurance (J$)', jmd(v.totalFees + v.totalInsurance)],
    ['Cash needed at the start (J$)', jmd(deposit + v.upfrontCash)],
    ['True yearly cost (%)', v.trueAnnualRatePct != null ? Math.round(v.trueAnnualRatePct * 100) / 100 : 'not available'],
    [],
    ['Month', 'Loan payment (J$)', 'Interest (J$)', 'Principal (J$)', 'Fees (J$)', 'Insurance (J$)', 'Total paid (J$)', 'Balance after (J$)'],
    ...v.schedule.map((r) => [r.month, r.payment, r.interest, r.principal, r.fees, r.insurance, r.payment + r.fees + r.insurance, r.balance]),
    [
      'Total',
      v.schedule.reduce((a, r) => a + r.payment, 0),
      v.schedule.reduce((a, r) => a + r.interest, 0),
      v.schedule.reduce((a, r) => a + r.principal, 0),
      v.schedule.reduce((a, r) => a + r.fees, 0),
      v.schedule.reduce((a, r) => a + r.insurance, 0),
      v.schedule.reduce((a, r) => a + r.payment + r.fees + r.insurance, 0),
      '',
    ],
    [],
    ['Year', 'You pay (J$)', 'Interest (J$)', 'Off the loan (J$)', 'Fees & insurance (J$)', 'Still owed (J$)'],
    ...loanYearRows(v.schedule).map((y) => [y.year, jmd(y.youPay), jmd(y.interest), jmd(y.principal), jmd(y.feesAndInsurance), jmd(y.balance)]),
  ]
  return toCsv(rows)
}

export const WORTH_MEASURES = [
  ['Bill savings', 'totalSaving'],
  ['What it costs', 'totalCost'],
  ['Better off by', 'net'],
  ['Pays for itself', 'paybackYear'],
  ['…in today’s money', 'discountedPaybackYear'],
  ['Net present value', 'npv'],
  ['Rate of return (IRR)', 'irrPct'],
] as const

/** One comparison cell as the page shows it (money in whole J$). */
export function worthCell(x: InvestmentMetrics | null, k: keyof InvestmentMetrics, money: (v: number) => string, pct: (v: number) => string): string {
  if (!x) return '—'
  const v = x[k]
  if (v == null) return k === 'npv' || k === 'discountedPaybackYear' ? 'Add a discount rate' : k === 'irrPct' ? 'n/a' : 'Not within the years shown'
  if (k === 'paybackYear' || k === 'discountedPaybackYear') return `Year ${v}`
  if (k === 'irrPct') return pct(v)
  return money(v)
}

export interface WorthCsvInput {
  price: number
  savingPerMonth: number | null
  years: number
  priceChangePct: number
  result: InvestmentResult
  hasLoan: boolean
  sensitivity: { pc: number; cashNet: number | null; cashPayback: number | null; financeNet: number | null }[]
  assumptions: string[]
}

/** The cash-vs-finance download: the same rows as the comparison table and the price-change table on the page. */
export function solarWorthCsv(i: WorthCsvInput): string {
  const money = (v: number) => String(jmd(v))
  const pct = (v: number) => `${Math.round(v * 10) / 10}%`
  const rows: Cell[][] = [
    ['Solar: cash vs finance — an estimate, not lender-approved terms'],
    ['System price (J$)', jmd(i.price)],
    ['Bill saving a month (J$)', i.savingPerMonth != null ? jmd(i.savingPerMonth) : ''],
    ['Years', i.years],
    ['Electricity price change (% a year)', i.priceChangePct],
    [],
    [`Over ${i.years} years (J$ unless stated)`, 'Pay cash', 'Finance'],
    ...WORTH_MEASURES.map(([t, k]) => [t, worthCell(i.result.cash, k, money, pct), i.hasLoan ? worthCell(i.result.finance, k, money, pct) : 'Set up a loan above']),
    [],
    ['If electricity prices change each year', 'Cash: better off by (J$)', 'Cash: pays back', ...(i.hasLoan ? ['Finance: better off by (J$)'] : [])],
    ...i.sensitivity.map((s) => [`${s.pc > 0 ? '+' : ''}${s.pc}% a year`, s.cashNet != null ? jmd(s.cashNet) : '—', s.cashPayback ? `Year ${s.cashPayback}` : 'Not within the years', ...(i.hasLoan ? [s.financeNet != null ? jmd(s.financeNet) : '—'] : [])]),
    [],
    ['Year', 'Bill saving (J$)', 'Maintenance & battery (J$)', 'Loan paid (J$)', 'Cumulative, cash (J$)', 'Cumulative, finance (J$)'],
    ...i.result.years.map((y) => [y.year, y.saving, y.costs, y.loanPaid, y.cumCash, y.cumFinance ?? '']),
    [],
    ['Assumptions', ...i.assumptions],
  ]
  return toCsv(rows)
}

export function downloadText(text: string, filename: string, type = 'text/csv') {
  const blob = new Blob([text], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}
