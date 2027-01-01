import { type CalcResult, type Assumption, refuse, isPositive } from './result'

/**
 * Solar system health from daily production (audit §12).
 *
 * Expected output for each day = system size × PVGIS typical kWh per kWp
 * for that month ÷ days in the month, less panel ageing. "Typical" is a
 * long-term average. Where the day's actual sunlight is known (`sun`), it
 * scales that day's expected output. Either way:
 *  - each window (7 / 30 / 90 days) gets an expected RANGE from PVGIS's
 *    year-to-year spread for those months, widened for shorter windows
 *    (daily weather treated as independent: spread × √(month days ÷ n));
 *  - days with almost nothing are set aside as downtime, not "low output";
 *  - a full battery on a zero-export system throttles the panels — that's
 *    curtailment, not a fault;
 *  - fewer than 7 usable days never produce a diagnosis.
 */

export const HEALTH = {
  /** Panel output lost per year of age (a common warranty figure); stated, editable. */
  degradationPerYear: 0.005,
  /** A day below this share of expected is treated as downtime (outage, inverter off, no data). */
  downtimeShare: 0.05,
  /** Never diagnose from fewer usable days than this. */
  minDays: 7,
  /** Relative year-to-year spread of a month's output when PVGIS doesn't give one. */
  fallbackMonthlySpread: 0.08,
  /** Range half-width in spreads (about 95% of typical weather). */
  bandSpreads: 2,
} as const

export interface DailyReading {
  /** YYYY-MM-DD */
  date: string
  kwh: number
}
export interface TypicalYield {
  /** kWh per kWp for Jan..Dec (PVGIS, with system losses). */
  monthly: number[]
  monthlySd?: number[]
  /** kWh/m² on the panel plane per month. */
  monthlyIrradiation?: number[]
}
export interface HealthInput {
  readings: DailyReading[]
  kwp: number
  typical: TypicalYield
  ageYears?: number
  /** The inverter can't sell to JPS (zero export / export limited). */
  zeroExport?: boolean
  /** The battery is often full by early afternoon. */
  batteryOftenFull?: boolean
  /** Each day's sunlight ÷ the usual for its month (YYYY-MM-DD → ratio). Days without one use the typical. */
  sun?: Record<string, number>
  /** Days the owner knows the system was off (outage, maintenance). */
  excluded?: string[]
}

export type WindowStatus = 'below' | 'within' | 'above' | 'not_enough'
export interface HealthWindow {
  days: 7 | 30 | 90
  usableDays: number
  actualKwh: number
  expectedKwh: number
  range: { low: number; high: number }
  /** actual ÷ expected */
  index: number | null
  /** Classic performance ratio, kWh ÷ (kWp × sunlight on the panels), when PVGIS gave sunlight. */
  pr: number | null
  status: WindowStatus
}
export type HealthVerdict = 'insufficient' | 'healthy' | 'short_dip' | 'recent_low' | 'persistent_low' | 'curtailed' | 'seasonal_low' | 'high'
export interface HealthResult {
  verdict: HealthVerdict
  headline: string
  windows: HealthWindow[]
  usableDays: number
  downtimeDays: string[]
  monthly: { month: string; index: number; days: number }[]
  explanations: string[]
  next: string
  inspect: 'no' | 'if_no_change' | 'yes'
  deviationPct: number | null
  /** Usable days whose expected output allows for that day's actual sunlight. */
  weatherDays: number
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function expectedForDay(date: string, kwp: number, t: TypicalYield, ageYears = 0, sunRatio = 1): { kwh: number; spread: number; sun: number | null; month: number } {
  const d = new Date(`${date}T12:00:00Z`)
  const m = d.getUTCMonth()
  const dim = daysInMonth(d.getUTCFullYear(), m)
  const ageing = Math.max(0, 1 - HEALTH.degradationPerYear * Math.max(0, ageYears))
  const base = t.monthly[m] / dim
  const spread = t.monthlySd && t.monthly[m] > 0 ? t.monthlySd[m] / t.monthly[m] : HEALTH.fallbackMonthlySpread
  return { kwh: kwp * base * ageing * sunRatio, spread, sun: t.monthlyIrradiation ? (t.monthlyIrradiation[m] / dim) * sunRatio : null, month: m }
}

export function systemHealth(i: HealthInput): CalcResult<HealthResult> {
  if (!isPositive(i.kwp) || i.kwp > 2000) return refuse('missing_input', ['kwp'], 'Enter your system size in kWp (on your design, invoice or the inverter app).')
  if (!Array.isArray(i.typical.monthly) || i.typical.monthly.length !== 12) return refuse('missing_input', ['typical'], 'Choose where the system is, so we can get typical sun data.')
  const clean = new Map<string, number>()
  for (const r of i.readings) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Number.isFinite(r.kwh) || r.kwh < 0) continue
    clean.set(r.date, (clean.get(r.date) ?? 0) + r.kwh)
  }
  if (!clean.size) return refuse('missing_input', ['readings'], 'Add daily production — import a file, a screenshot, or type the days in.')
  const age = Math.max(0, i.ageYears ?? 0)
  const excluded = new Set(i.excluded ?? [])
  const dates = [...clean.keys()].sort()
  const last = new Date(`${dates[dates.length - 1]}T12:00:00Z`)

  const downtime: string[] = []
  const usable: { date: string; kwh: number; exp: ReturnType<typeof expectedForDay> }[] = []
  for (const date of dates) {
    const kwh = clean.get(date)!
    const exp = expectedForDay(date, i.kwp, i.typical, age, isPositive(i.sun?.[date]) ? i.sun![date] : 1)
    if (excluded.has(date) || kwh < exp.kwh * HEALTH.downtimeShare) downtime.push(date)
    else usable.push({ date, kwh, exp })
  }

  const daysAgo = (n: number) => {
    const d = new Date(last)
    d.setUTCDate(d.getUTCDate() - n)
    return iso(d)
  }
  const judge = (inWin: typeof usable, need: number) => {
    const expected = inWin.reduce((a, u) => a + u.exp.kwh, 0)
    const rel = expected > 0 ? inWin.reduce((a, u) => a + u.exp.spread * u.exp.kwh, 0) / expected : HEALTH.fallbackMonthlySpread
    const band = HEALTH.bandSpreads * Math.min(0.45, rel * Math.sqrt(30.4 / Math.max(1, inWin.length)))
    const index = expected > 0 ? inWin.reduce((a, u) => a + u.kwh, 0) / expected : null
    return inWin.length < need || index == null ? 'not_enough' : index < 1 - band ? 'below' : index > 1 + band ? 'above' : 'within'
  }
  // The 60 days before the last 30: was it low then too? (persistent vs recent)
  const earlier = judge(usable.filter((u) => u.date >= daysAgo(89) && u.date < daysAgo(29)), 20)

  const windows: HealthWindow[] = ([7, 30, 90] as const).map((n) => {
    const inWin = usable.filter((u) => u.date >= daysAgo(n - 1))
    const need = n === 7 ? 5 : n === 30 ? 20 : 60
    const actual = inWin.reduce((a, u) => a + u.kwh, 0)
    const expected = inWin.reduce((a, u) => a + u.exp.kwh, 0)
    // Spread for the window: each month's relative spread, weighted by expected, widened for fewer days.
    const rel = expected > 0 ? inWin.reduce((a, u) => a + u.exp.spread * u.exp.kwh, 0) / expected : HEALTH.fallbackMonthlySpread
    const spread = Math.min(0.45, rel * Math.sqrt(30.4 / Math.max(1, inWin.length)))
    const band = HEALTH.bandSpreads * spread
    const sun = inWin.every((u) => u.exp.sun != null) ? inWin.reduce((a, u) => a + (u.exp.sun ?? 0), 0) : null
    const index = expected > 0 ? actual / expected : null
    const status: WindowStatus = inWin.length < need || index == null ? 'not_enough' : index < 1 - band ? 'below' : index > 1 + band ? 'above' : 'within'
    return {
      days: n,
      usableDays: inWin.length,
      actualKwh: actual,
      expectedKwh: expected,
      range: { low: expected * Math.max(0, 1 - band), high: expected * (1 + band) },
      index,
      pr: sun && sun > 0 ? actual / (i.kwp * sun) : null,
      status,
    }
  })

  // Month by month (each month's own typical), to tell seasonal from persistent.
  const byMonth = new Map<string, { a: number; e: number; n: number; m: number }>()
  for (const u of usable) {
    const k = u.date.slice(0, 7)
    const v = byMonth.get(k) ?? { a: 0, e: 0, n: 0, m: u.exp.month }
    byMonth.set(k, { a: v.a + u.kwh, e: v.e + u.exp.kwh, n: v.n + 1, m: v.m })
  }
  const monthly = [...byMonth.entries()].filter(([, v]) => v.n >= 7).map(([k, v]) => ({ month: `${MONTHS[v.m]} ${k.slice(0, 4)}`, index: v.a / v.e, days: v.n, m: v.m }))

  const [w7, w30] = windows
  const explanations: string[] = []
  if (downtime.length)
    explanations.push(`${downtime.length} day${downtime.length === 1 ? '' : 's'} with almost no output (or marked as off) — set aside as downtime: a power cut with a grid-tied inverter, the inverter switched off, or missing data. Not counted as low performance.`)
  if (age > 0) explanations.push(`Expected output allows ${(HEALTH.degradationPerYear * 100).toFixed(1)}% a year for panel ageing (${age} year${age === 1 ? '' : 's'}).`)
  const weatherDays = usable.filter((u) => isPositive(i.sun?.[u.date])).length
  const lastWeek = usable.filter((u) => u.date >= daysAgo(6))
  const weekKnown = lastWeek.length > 0 && lastWeek.filter((u) => isPositive(i.sun?.[u.date])).length / lastWeek.length >= 0.7
  if (weatherDays) explanations.push(`Expected output allows for how sunny it actually was on ${weatherDays} of ${usable.length} days (NASA satellite data for the parish).${weatherDays < usable.length ? ' The rest use the long-term average: NASA publishes about a week behind.' : ''}`)
  const curtailmentPossible = !!(i.zeroExport && i.batteryOftenFull)

  let verdict: HealthVerdict
  let next: string
  let inspect: HealthResult['inspect'] = 'no'
  const lowMonths = monthly.filter((x) => x.index < 0.8)
  const WINTER = [10, 11, 0, 1]
  // Seasonal needs evidence: at least two low low-sun months and at least two normal months outside them.
  // One low winter month after good months looks the same as a sudden fault, so it isn't called seasonal.
  const winterOnly = lowMonths.length >= 2 && lowMonths.every((x) => WINTER.includes(x.m)) && monthly.filter((x) => !WINTER.includes(x.m) && x.index >= 0.9).length >= 2
  const startedInWinter = !winterOnly && lowMonths.length > 0 && WINTER.includes(lowMonths[0].m)
  if (usable.length < HEALTH.minDays || w7.status === 'not_enough') {
    verdict = 'insufficient'
    next = `Add at least ${HEALTH.minDays} days (30 or more is better). One day can be half of normal just from cloud, so we don’t judge on a single day.`
  } else if ((w30.status === 'above' || (w30.status === 'not_enough' && w7.status === 'above')) && (w30.index ?? w7.index ?? 0) > 1.25) {
    verdict = 'high'
    next = 'Check the system size you entered and that the figures are kWh (not Wh), and per day.'
    explanations.push('Output well above typical for this place and season usually means a units or system-size mix-up.')
  } else if (winterOnly) {
    verdict = 'seasonal_low'
    inspect = 'if_no_change'
    next = 'Low only in the low-sun months points to shade when the sun sits lower in the south (a tree, a tank, a neighbour’s building). Look along the south side at midday in December.'
  } else if (w30.status === 'below' && earlier === 'below') {
    verdict = curtailmentPossible ? 'curtailed' : 'persistent_low'
    if (verdict === 'persistent_low') {
      inspect = 'yes'
      next = 'Clean the panels if they’re dusty and check the app for alarms. If it’s still low after that, book an inspection — this is more than weather.'
    } else {
      inspect = 'if_no_change'
      next = 'Judge it on days when the battery was charging or the house was busy; if those are still low, book an inspection.'
    }
  } else if (w30.status === 'below') {
    verdict = curtailmentPossible ? 'curtailed' : 'recent_low'
    inspect = 'if_no_change'
    next = curtailmentPossible
      ? 'Judge it on days when the battery was charging or the house was busy.'
      : 'Check for new shade, dirt or an alarm in the app. If the next two weeks are still below range, book an inspection.'
  } else if (w7.status === 'below') {
    verdict = curtailmentPossible ? 'curtailed' : 'short_dip'
    if (weekKnown && verdict === 'short_dip') inspect = 'if_no_change'
    next = weekKnown
      ? 'The sunlight those days doesn’t explain it. Look at the app for alarms, and at the panels for new shade or dirt, then check again next week.'
      : 'A low week on its own is usually weather. Check again next week; if it was a sudden drop on clear days, look at the app for alarms.'
  } else {
    verdict = 'healthy'
    next = 'Keep the routine below — a glance at the app daily and a comparison each month.'
  }
  if (curtailmentPossible && verdict === 'curtailed')
    explanations.push('Your system can’t sell to JPS and the battery is often full, so the inverter throttles the panels once there’s nowhere to put the power. That reads as low output but isn’t a fault.')
  else if (i.zeroExport) explanations.push('Zero-export systems can throttle on light-use days once the battery is full; busy days give the fairest test.')
  if (startedInWinter && (verdict === 'recent_low' || verdict === 'persistent_low'))
    explanations.push('It dropped as the sun got lower for winter — new shade to the south (a tree, a tank, a building) is a likely cause; if so it should recover from March.')
  if ((verdict === 'short_dip' && !weekKnown) || (verdict === 'recent_low' && !weatherDays)) explanations.push('Typical output is a long-term average; a cloudy spell can pull a week 30–50% under it.')

  const ref = w30.status !== 'not_enough' ? w30 : w7
  const HEAD: Record<HealthVerdict, string> = {
    insufficient: 'Not enough days to judge yet',
    healthy: 'Working as expected',
    short_dip: weekKnown ? 'A low week, even allowing for the weather' : 'A low week — most likely weather',
    recent_low: 'Below the expected range this month',
    persistent_low: 'Consistently below the expected range',
    curtailed: 'Low, but likely throttled by a full battery',
    seasonal_low: 'Low in the low-sun months only',
    high: 'Higher than possible — check the figures',
  }
  const assumptions: Assumption[] = [
    { id: 'health.typical', description: 'Expected output is the long-term typical for that month at this place, tilt and direction' + (weatherDays ? ', scaled by that day’s sunlight against the usual for the month where NASA has it.' : ' — not that day’s weather.'), value: 1 },
    { id: 'health.range', description: `Expected range is ±${HEALTH.bandSpreads} × the year-to-year spread for those months${i.typical.monthlySd ? ' (from the solar data)' : ` (assumed ${HEALTH.fallbackMonthlySpread * 100}%)`}, widened for shorter windows.`, value: HEALTH.bandSpreads },
    { id: 'health.downtime', description: `Days under ${HEALTH.downtimeShare * 100}% of expected count as downtime.`, value: HEALTH.downtimeShare },
    { id: 'health.ageing', description: `Panels lose ${(HEALTH.degradationPerYear * 100).toFixed(1)}% a year.`, value: HEALTH.degradationPerYear },
  ]
  return {
    ok: true,
    value: {
      verdict,
      headline: HEAD[verdict],
      windows,
      usableDays: usable.length,
      downtimeDays: downtime,
      monthly: monthly.map(({ month, index, days }) => ({ month, index, days })),
      explanations,
      next,
      inspect,
      deviationPct: verdict === 'insufficient' || ref.index == null ? null : (ref.index - 1) * 100,
      weatherDays,
    },
    basis: 'customer_entered',
    assumptions,
    warnings: [],
  }
}
