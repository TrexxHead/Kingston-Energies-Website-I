import type { CalcResult } from './result'
import { refuse } from './result'

/**
 * When the home uses its electricity, from the appliance list (audit §8.3).
 *
 * Each appliance's "when it runs" (day / evening / night / all day) splits its
 * daily energy into the part used while the sun is up and the part used after
 * dark. Solar can only cover the first part directly; the second needs a battery
 * or the grid. Appliances without a time of use are reported, not guessed.
 */

export type TimeOfUse = 'day' | 'evening' | 'night' | 'all_day'

/** Share of an all-day load that falls while the sun is up. */
export const ALL_DAY_SUN_UP_SHARE = 0.5
/** Below this share of energy with a known time of use, no split is offered. */
export const MIN_TIME_OF_USE_COVERAGE = 0.6

export interface TimeOfUseItem {
  name: string
  kwhPerDay: number
  timeOfUse?: TimeOfUse
}

export interface TimeOfUseSplit {
  /** Share of the known energy used while the sun is up (0–1). */
  daytimeShare: number
  /** 1 − daytimeShare. */
  afterDarkShare: number
  /** Share of all listed energy whose time of use is known (0–1). */
  coverage: number
  daytimeKwh: number
  afterDarkKwh: number
  unknownKwh: number
  /** Appliances using energy whose time of use isn't set. */
  unknown: string[]
}

const SUN_UP: Record<TimeOfUse, number> = { day: 1, evening: 0, night: 0, all_day: ALL_DAY_SUN_UP_SHARE }

export function timeOfUseSplit(items: TimeOfUseItem[]): CalcResult<TimeOfUseSplit> {
  let day = 0
  let dark = 0
  let unknown = 0
  const unknownNames: string[] = []
  for (const i of items) {
    if (!(Number.isFinite(i.kwhPerDay) && i.kwhPerDay > 0)) continue
    if (!i.timeOfUse) {
      unknown += i.kwhPerDay
      unknownNames.push(i.name)
      continue
    }
    const s = SUN_UP[i.timeOfUse]
    day += i.kwhPerDay * s
    dark += i.kwhPerDay * (1 - s)
  }
  const known = day + dark
  const total = known + unknown
  if (total <= 0) return refuse('missing_input', ['devices'], 'Add appliances with their daily use first.')
  if (known <= 0) return refuse('missing_input', ['timeOfUse'], 'Say when your appliances run (day, evening, night or all day) to work out the split.')
  const coverage = known / total
  if (coverage < MIN_TIME_OF_USE_COVERAGE) {
    return refuse(
      'missing_input',
      ['timeOfUse'],
      `Only ${Math.round(coverage * 100)}% of your use has a time set — add when ${unknownNames.slice(0, 3).join(', ')}${unknownNames.length > 3 ? '…' : ''} run${unknownNames.length === 1 ? 's' : ''} first.`,
    )
  }
  const daytimeShare = day / known
  return {
    ok: true,
    value: { daytimeShare, afterDarkShare: 1 - daytimeShare, coverage, daytimeKwh: day, afterDarkKwh: dark, unknownKwh: unknown, unknown: unknownNames },
    basis: 'customer_entered',
    assumptions: [
      { id: 'tou.all_day', description: `An appliance that runs all day uses ${Math.round(ALL_DAY_SUN_UP_SHARE * 100)}% of its energy while the sun is up (about 12 hours of daylight in Jamaica).`, value: ALL_DAY_SUN_UP_SHARE },
      { id: 'tou.evening_dark', description: 'Evening and night use is after dark, so solar can’t cover it directly.' },
      ...(unknown > 0 ? [{ id: 'tou.unknown_follows', description: `Appliances without a time set (${unknownNames.join(', ')}) are assumed to follow the same split as the rest.` }] : []),
    ],
    warnings: [],
  }
}
