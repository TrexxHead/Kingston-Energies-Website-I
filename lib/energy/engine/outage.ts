import type { Range } from './basis'
import type { CheckStatus, PowerCheck } from './battery'
import type { ScenarioDevice, ScenarioTotals } from './scenario'

/**
 * Planning for a specific outage (audit §18.1–18.2). Five checks are kept
 * apart because they fail for different reasons and need different fixes:
 * a battery can hold enough energy for a fridge and still be unable to run
 * or start it.
 *
 *   1. energy    — is there enough stored energy for this outage?
 *   2. running   — can the output carry what's on together? (checkContinuousOutput)
 *   3. motor     — can it start the motors? (checkSurge)
 *   4. reserve   — is the reserve left untouched at the end?
 *   5. schedule  — can the planned use actually happen (no device bigger
 *                  than the output, no more than 24 h a day, staggering)?
 *
 * Outage energy for each device: its daily energy spread over the outage
 * (base). For outages under a day the high case assumes the day's use falls
 * inside the outage — e.g. evening lights during an evening cut — capped by
 * running power × outage hours. Unknown inputs stay unknown.
 */

export interface OutageScenario {
  id: string
  label: string
  hours: number
  note?: string
}
export const OUTAGE_SCENARIOS: OutageScenario[] = [
  { id: 'evening', label: 'Evening outage', hours: 5, note: 'about 6 pm to 11 pm' },
  { id: 'h12', label: '12 hours', hours: 12 },
  { id: 'h24', label: '24 hours', hours: 24 },
  { id: 'd3', label: '3 days', hours: 72 },
  { id: 'd7', label: '7 days', hours: 168 },
]

export const PRIORITIES = ['critical', 'high', 'moderate', 'optional'] as const
export type Priority = (typeof PRIORITIES)[number]
export const PRIORITY_LABEL: Record<Priority, string> = { critical: 'Critical', high: 'High', moderate: 'Moderate', optional: 'Optional' }
export const PRIORITY_HINT: Record<Priority, string> = {
  critical: 'Communication and equipment someone depends on',
  high: 'Refrigeration, lights you need, internet',
  moderate: 'Fans, some electronics',
  optional: 'Entertainment and anything that can wait',
}

/** A starting suggestion from the device's name only — the visitor sets the real priority. */
export function suggestPriority(name: string): Priority {
  const n = name.toLowerCase()
  if (/oxygen|concentrator|cpap|bipap|nebuli|dialysis|insulin|medical|ventilator|suction|radio|phone|router|modem|wi-?fi/.test(n)) return /router|modem|wi-?fi/.test(n) ? 'high' : 'critical'
  if (/fridge|refrigerator|freezer|light|bulb|lamp|pump|internet/.test(n)) return 'high'
  if (/fan|laptop|computer|charger|tablet/.test(n)) return 'moderate'
  if (/tv|television|speaker|game|console|stereo|microwave|kettle|iron|hair/.test(n)) return 'optional'
  return 'moderate'
}
/** Names that suggest medical equipment, to prompt planning guidance (never a diagnosis). */
export const looksMedical = (name: string) => /oxygen|concentrator|cpap|bipap|nebuli|dialysis|insulin|medical|ventilator|suction|feeding pump|wheelchair|hoist/i.test(name)

/** Engine policy: keep at least this share of the battery unplanned. */
export const MIN_RESERVE_FRACTION = 0.1

export interface OutageCheck {
  status: CheckStatus
  detail: string
}

export function outageEnergyWh(kwhPerDay: Range | null, runningWatts: number | null, hours: number): Range | null {
  if (!kwhPerDay || !(hours > 0)) return null
  const spread = (kwh: number) => (kwh * 1000 * hours) / 24
  const low = spread(kwhPerDay.low)
  const base = spread(kwhPerDay.base)
  let high = spread(kwhPerDay.high)
  if (hours < 24) {
    const dayWh = kwhPerDay.high * 1000
    high = Math.max(base, Math.min(dayWh, runningWatts != null ? runningWatts * hours : dayWh))
  }
  return { low, base, high }
}

export interface OutageChecksInput {
  devices: ScenarioDevice[]
  totals: ScenarioTotals
  /** Energy the visitor can use, already net of reserve and losses. */
  deliverableWh: Range
  reserveFraction: number
  hours: number
  continuous: PowerCheck
  surge: PowerCheck
  continuousWatts?: number
}

export interface OutageChecks {
  neededWh: Range
  leftoverWh: Range
  energy: OutageCheck
  running: PowerCheck
  motor: PowerCheck
  reserve: OutageCheck
  schedule: OutageCheck
  /** Devices that need more than the rated output on their own — they can't run at all. */
  tooBig: string[]
}

const r0 = (n: number) => Math.round(n).toLocaleString('en-JM')
const sumRanges = (rs: Range[]): Range => rs.reduce((a, b) => ({ low: a.low + b.low, base: a.base + b.base, high: a.high + b.high }), { low: 0, base: 0, high: 0 })

export function outageChecks(i: OutageChecksInput): OutageChecks {
  const per = i.totals.devices.map((d) => outageEnergyWh(d.kwhPerDay, d.runningWatts, i.hours)).filter((x): x is Range => !!x)
  const need = sumRanges(per)
  const have = i.deliverableWh
  const leftover = { low: have.low - need.high, base: have.base - need.base, high: have.high - need.low }

  const energy: OutageCheck = !(i.hours > 0)
    ? { status: 'unknown', detail: 'Choose how long the outage is.' }
    : have.low >= need.high
      ? { status: 'pass', detail: `Needs about ${r0(need.base)} Wh (up to ${r0(need.high)} Wh if most of the day’s use falls in the outage); you can use about ${r0(have.base)} Wh.` }
      : have.base >= need.base
        ? { status: 'marginal', detail: `Needs about ${r0(need.base)} Wh and you can use about ${r0(have.base)} Wh — enough in the middle case, but not if use is heavier (up to ${r0(need.high)} Wh) or the battery delivers less.` }
        : { status: 'fail', detail: `Needs about ${r0(need.base)} Wh but you can only use about ${r0(have.base)} Wh — it runs out after about ${hoursText(i.hours * (have.base / Math.max(1, need.base)))}.` }

  const reservePct = Math.round(i.reserveFraction * 100)
  const reserve: OutageCheck =
    energy.status === 'unknown'
      ? { status: 'unknown', detail: 'Depends on the outage length.' }
      : energy.status === 'fail'
        ? { status: 'fail', detail: reservePct > 0 ? `You’d have to dip into the ${reservePct}% reserve — or run out — before power returns.` : 'Nothing is kept back, and the battery runs flat before power returns.' }
        : i.reserveFraction < MIN_RESERVE_FRACTION
          ? { status: 'marginal', detail: `Only ${reservePct}% is kept back. Planning to run the battery nearly flat leaves nothing if the outage runs long; we suggest keeping at least ${MIN_RESERVE_FRACTION * 100}%.` }
          : energy.status === 'marginal'
            ? { status: 'marginal', detail: `The ${reservePct}% reserve stays untouched in the middle case, but heavier use would eat into it.` }
            : { status: 'pass', detail: `The ${reservePct}% reserve stays untouched, with about ${r0(Math.max(0, leftover.base))} Wh to spare.` }

  // Schedule: can the planned use happen at all, and when?
  const cont = i.continuousWatts && i.continuousWatts > 0 ? i.continuousWatts : null
  const overDay = i.totals.devices.filter((d) => d.kwhPerDay && d.runningWatts && d.runningWatts > 0 && d.kwhPerDay.base * 1000 > d.runningWatts * 24 + 1e-6)
  const perUnit = i.devices
    .map((d) => {
      const r = i.totals.devices.find((x) => x.deviceId === d.deviceId)
      return r?.runningWatts != null && d.quantity > 0 ? { name: d.name, w: r.runningWatts / d.quantity } : null
    })
    .filter((x): x is { name: string; w: number } => !!x)
    .sort((a, b) => b.w - a.w)
  let schedule: OutageCheck
  if (overDay.length) schedule = { status: 'fail', detail: `${overDay.map((d) => d.name).join(', ')} ${overDay.length > 1 ? 'are' : 'is'} set to run more than 24 hours a day — check the hours.` }
  else if (!cont) schedule = { status: 'unknown', detail: 'Add the rated output to check whether everything can run when you need it.' }
  else if (perUnit[0] && perUnit[0].w > cont) schedule = { status: 'fail', detail: `${perUnit[0].name} (${r0(perUnit[0].w)} W) needs more than the ${r0(cont)} W output on its own — it can’t run from this battery at any time.` }
  else if (i.totals.simultaneousWatts > cont) {
    const big = perUnit.slice(0, 2).map((p) => p.name)
    schedule = { status: 'marginal', detail: `Possible only if you don’t run everything at once${big.length > 1 ? ` — e.g. take turns with ${big.join(' and ')}` : ''}. Everything together is ${r0(i.totals.simultaneousWatts)} W against ${r0(cont)} W.` }
  } else schedule = { status: 'pass', detail: `Everything can run when you want it — ${r0(i.totals.simultaneousWatts)} W together is within the ${r0(cont)} W output.` }

  const tooBig = cont ? perUnit.filter((p) => p.w > cont).map((p) => p.name) : []
  return { neededWh: need, leftoverWh: leftover, energy, running: i.continuous, motor: i.surge, reserve, schedule, tooBig }
}

function hoursText(h: number): string {
  return h >= 48 ? `${Math.round((h / 24) * 10) / 10} days` : `${Math.round(h * 10) / 10} hours`
}

/**
 * Priority plan: add tiers in order (critical → optional) and report, for
 * each cumulative set, the energy it needs for the outage and whether it
 * fits — so the visitor sees what to switch off first.
 */
export interface TierRow {
  priority: Priority
  devices: string[]
  neededWh: Range
  cumulativeWh: Range
  fits: 'yes' | 'tight' | 'no'
  /** Devices in this tier that the output can't run at all (energy aside). */
  blocked: string[]
}
export function priorityPlan(totals: ScenarioTotals, priorities: Record<string, Priority>, hours: number, deliverableWh: Range, tooBig: string[] = []): TierRow[] {
  let cum: Range = { low: 0, base: 0, high: 0 }
  const rows: TierRow[] = []
  for (const p of PRIORITIES) {
    const ds = totals.devices.filter((d) => (priorities[d.deviceId] ?? 'moderate') === p)
    const e = ds.map((d) => outageEnergyWh(d.kwhPerDay, d.runningWatts, hours)).filter((x): x is Range => !!x)
    if (!ds.length) continue
    const need = sumRanges(e)
    cum = { low: cum.low + need.low, base: cum.base + need.base, high: cum.high + need.high }
    rows.push({
      priority: p,
      devices: ds.map((d) => d.name),
      neededWh: need,
      cumulativeWh: cum,
      fits: deliverableWh.low >= cum.high ? 'yes' : deliverableWh.base >= cum.base ? 'tight' : 'no',
      blocked: ds.map((d) => d.name).filter((n) => tooBig.includes(n)),
    })
  }
  return rows
}
