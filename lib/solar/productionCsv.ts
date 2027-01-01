import type { DailyReading } from '@/lib/energy/engine/health'

/**
 * Read daily solar production from an inverter app's CSV export (audit
 * §12.2). Exports differ by brand, so: find a date column and an energy
 * column by their headings (the visitor can override), detect Wh/kWh/MWh,
 * read day-first or month-first dates (day-first when it can't tell — as
 * written in Jamaica — with a warning), add up several rows for one day, and
 * turn running totals into daily figures only when asked.
 */

export interface CsvTable {
  headers: string[]
  rows: string[][]
}
export interface CsvParse {
  readings: DailyReading[]
  dateCol: number
  kwhCol: number
  unit: 'kWh' | 'Wh' | 'MWh'
  warnings: string[]
  /** The column looks like a running total (never falls, large). */
  looksCumulative: boolean
}

export function splitCsv(text: string): CsvTable {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { headers: [], rows: [] }
  const sep = [',', ';', '\t'].map((c) => [c, (lines[0].match(new RegExp(c === '\t' ? '\t' : `\\${c}`, 'g')) ?? []).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const split = (line: string) => {
    const out: string[] = []
    let cur = ''
    let q = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (q && line[i + 1] === '"') (cur += '"'), i++
        else q = !q
      } else if (ch === sep && !q) out.push(cur.trim()), (cur = '')
      else cur += ch
    }
    out.push(cur.trim())
    return out
  }
  const [head, ...rest] = lines.map(split)
  return { headers: head, rows: rest.slice(0, 5000) }
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')
function valid(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null
}

/** Parse one date cell. `order` decides a/b/yyyy when both parts are ≤ 12. */
export function parseDate(cell: string, order: 'dmy' | 'mdy' = 'dmy'): string | null {
  const s = cell.trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return valid(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    return order === 'dmy' ? valid(y, +m[2], +m[1]) : valid(y, +m[1], +m[2])
  }
  m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-,]+(\d{4})/)
  if (m && MONTH_NAMES.includes(m[2].toLowerCase())) return valid(+m[3], MONTH_NAMES.indexOf(m[2].toLowerCase()) + 1, +m[1])
  m = s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/)
  if (m && MONTH_NAMES.includes(m[1].toLowerCase())) return valid(+m[3], MONTH_NAMES.indexOf(m[1].toLowerCase()) + 1, +m[2])
  return null
}

function detectOrder(cells: string[]): { order: 'dmy' | 'mdy'; ambiguous: boolean } {
  let first = false
  let second = false
  for (const c of cells) {
    const m = c.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/)
    if (!m) continue
    if (+m[1] > 12) first = true
    if (+m[2] > 12) second = true
  }
  if (second && !first) return { order: 'mdy', ambiguous: false }
  return { order: 'dmy', ambiguous: !first && cells.some((c) => /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(c.trim())) }
}

const num = (s: string) => {
  const t = s.replace(/[^\d.,-]/g, '')
  // "1.234,5" (European) vs "1,234.5"
  const v = /,\d{1,2}$/.test(t) && !t.includes('.') ? Number(t.replace(',', '.')) : Number(t.replace(/,/g, ''))
  return t && Number.isFinite(v) ? v : NaN
}

export function guessColumns(t: CsvTable): { dateCol: number; kwhCol: number } {
  const h = t.headers.map((x) => x.toLowerCase())
  let dateCol = h.findIndex((x) => /date|day|time|period/.test(x))
  if (dateCol < 0) dateCol = t.rows[0]?.findIndex((c) => parseDate(c) != null) ?? -1
  const score = (x: string) => (/(pv|solar|yield|production|generat|produced|e-?day|energy)/.test(x) ? 2 : 0) + (/kwh|wh/.test(x) ? 1 : 0) - (/(consum|load|grid|import|export|feed|batter|charg|purchas|sold)/.test(x) ? 3 : 0) - (/total|cumul|lifetime/.test(x) ? 1 : 0)
  let kwhCol = -1
  let best = 0
  h.forEach((x, i) => {
    if (i === dateCol) return
    const sc = score(x)
    if (sc > best) (best = sc), (kwhCol = i)
  })
  if (kwhCol < 0) kwhCol = h.findIndex((_, i) => i !== dateCol && t.rows.slice(0, 5).every((r) => Number.isFinite(num(r[i] ?? ''))))
  return { dateCol, kwhCol }
}

export function readProduction(t: CsvTable, opts: { dateCol?: number; kwhCol?: number; cumulative?: boolean } = {}): CsvParse {
  const g = guessColumns(t)
  const dateCol = opts.dateCol ?? g.dateCol
  const kwhCol = opts.kwhCol ?? g.kwhCol
  const warnings: string[] = []
  const head = (t.headers[kwhCol] ?? '').toLowerCase()
  const unit: CsvParse['unit'] = /mwh/.test(head) ? 'MWh' : /(^|[^k])wh/.test(head) && !/kwh/.test(head) ? 'Wh' : 'kWh'
  const scale = unit === 'Wh' ? 1 / 1000 : unit === 'MWh' ? 1000 : 1
  if (dateCol < 0 || kwhCol < 0) return { readings: [], dateCol, kwhCol, unit, warnings: ['Couldn’t find a date column and a production column — choose them below.'], looksCumulative: false }
  const { order, ambiguous } = detectOrder(t.rows.map((r) => r[dateCol] ?? ''))
  if (ambiguous) warnings.push('Dates could be day/month or month/day — read as day/month (as written in Jamaica). Check the first and last dates.')
  const perDay = new Map<string, number>()
  const seen = new Map<string, number>()
  let skipped = 0
  for (const r of t.rows) {
    const date = parseDate(r[dateCol] ?? '', order)
    const v = num(r[kwhCol] ?? '')
    if (!date || !Number.isFinite(v)) {
      skipped++
      continue
    }
    seen.set(date, (seen.get(date) ?? 0) + 1)
    perDay.set(date, opts.cumulative ? Math.max(perDay.get(date) ?? 0, v * scale) : (perDay.get(date) ?? 0) + v * scale)
  }
  if (skipped) warnings.push(`${skipped} row${skipped === 1 ? '' : 's'} without a readable date or number skipped.`)
  if ([...seen.values()].some((n) => n > 1) && !opts.cumulative) warnings.push('Some days have several rows — they were added together (interval energy). If the file is power readings (W), use the daily export instead.')
  let readings = [...perDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, kwh]) => ({ date, kwh }))
  const vals = readings.map((r) => r.kwh)
  const looksCumulative = vals.length > 3 && vals.every((v, i) => i === 0 || v >= vals[i - 1]) && vals[vals.length - 1] > 20 * Math.max(0.01, vals[0])
  if (opts.cumulative) {
    // Running totals → each day's difference; the first day has no previous reading.
    readings = readings.slice(1).map((r, i) => ({ date: r.date, kwh: Math.max(0, r.kwh - readings[i].kwh) }))
    warnings.push('Running totals turned into daily figures; the first day is dropped.')
  } else if (looksCumulative) warnings.push('These numbers only ever go up — they look like running totals. Tick “running totals” if so.')
  return { readings, dateCol, kwhCol, unit, warnings, looksCumulative }
}
