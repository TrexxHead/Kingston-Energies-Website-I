import { type CalcResult, type Assumption, refuse, isPositive, isNonNegative } from './result'

/**
 * Business outage cost (engine 1.11.0, audit §19.3). Every figure comes from
 * the owner of the business; nothing is assumed except what's stated.
 *
 * Revenue at risk is NOT the same as loss: sales that customers come back
 * for later aren't lost, and a lost sale only costs its gross margin. So:
 *   hours affected   = outage hours + recovery hours
 *   revenue at risk  = revenue/hour × share of trade that stops × (1 − share
 *                      an existing backup keeps running) × hours affected
 *   lost sales       = revenue at risk × (1 − share recovered later)
 *   lost profit      = lost sales × gross margin
 *   economic loss    = lost profit + idle wages + spoilage + restart costs
 * Without a gross margin, only revenue at risk is given (never a guess).
 */
export interface BusinessOutageInput {
  revenuePerHour: number
  outageHours: number
  /** Share of trade that stops during the outage, 0–1. */
  disruptedShare: number
  /** Extra hours after power returns before trade is back to normal. */
  recoveryHours?: number
  grossMarginPct?: number
  /** Share of lost sales that customers make up later, 0–1. */
  recoverableShare?: number
  /** Wages paid for staff who can't work, J$ per hour of outage. */
  idleLabourPerHour?: number
  /** Stock thrown away after an outage this long, J$. */
  spoilage?: number
  /** One-off costs to get going again (reboots, call-outs, re-stocking), J$. */
  restartCost?: number
  /** Share of the disrupted trade an existing generator/battery keeps going, 0–1. */
  backupCoverShare?: number
  outagesPerYear?: number
}

export interface BusinessOutageResult {
  hoursAffected: number
  revenueAtRisk: number
  lostSales: number
  lostGrossProfit: number | null
  directCosts: { idleLabour: number; spoilage: number; restart: number; total: number }
  economicLoss: number | null
  perYear: { revenueAtRisk: number; economicLoss: number | null } | null
  /** Largest single part of the economic loss, for "where to start". */
  biggestPart: 'lost_profit' | 'idle_labour' | 'spoilage' | 'restart' | null
}

const share = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1

export function businessOutageCost(i: BusinessOutageInput): CalcResult<BusinessOutageResult> {
  if (!isPositive(i.revenuePerHour)) return refuse('missing_input', ['revenuePerHour'], 'Enter your typical sales per trading hour.')
  if (!isPositive(i.outageHours) || i.outageHours > 24 * 14) return refuse('missing_input', ['outageHours'], 'Enter how long the outage lasts (up to 14 days).')
  if (!share(i.disruptedShare)) return refuse('invalid_input', ['disruptedShare'], 'The share of trade that stops must be 0–100%.')
  if (i.recoveryHours != null && !isNonNegative(i.recoveryHours)) return refuse('invalid_input', ['recoveryHours'], 'Recovery time can’t be negative.')
  if (i.grossMarginPct != null && !(i.grossMarginPct >= 0 && i.grossMarginPct <= 100)) return refuse('invalid_input', ['grossMarginPct'], 'Gross margin must be 0–100%.')
  if (i.recoverableShare != null && !share(i.recoverableShare)) return refuse('invalid_input', ['recoverableShare'], 'The share of sales made up later must be 0–100%.')
  if (i.backupCoverShare != null && !share(i.backupCoverShare)) return refuse('invalid_input', ['backupCoverShare'], 'Backup cover must be 0–100%.')
  for (const k of ['idleLabourPerHour', 'spoilage', 'restartCost', 'outagesPerYear'] as const) {
    if (i[k] != null && !isNonNegative(i[k])) return refuse('invalid_input', [k], 'Costs and counts can’t be negative.')
  }

  const assumptions: Assumption[] = []
  const hoursAffected = i.outageHours + (i.recoveryHours ?? 0)
  const cover = i.backupCoverShare ?? 0
  const revenueAtRisk = i.revenuePerHour * i.disruptedShare * (1 - cover) * hoursAffected
  const recoverable = i.recoverableShare ?? 0
  if (i.recoverableShare == null) assumptions.push({ id: 'biz.recoverable', description: 'No sales assumed to be made up later — enter a share if customers usually come back.' })
  const lostSales = revenueAtRisk * (1 - recoverable)
  const lostGrossProfit = i.grossMarginPct != null ? lostSales * (i.grossMarginPct / 100) : null

  const idleLabour = (i.idleLabourPerHour ?? 0) * i.outageHours
  const spoilage = i.spoilage ?? 0
  const restart = i.restartCost ?? 0
  const directTotal = idleLabour + spoilage + restart
  const economicLoss = lostGrossProfit != null ? lostGrossProfit + directTotal : null

  const warnings: string[] = []
  if (lostGrossProfit == null) warnings.push('Add your gross margin to turn revenue at risk into an actual loss — a lost sale only costs you its profit.')
  if (cover > 0) assumptions.push({ id: 'biz.backup', description: `Your existing backup keeps ${Math.round(cover * 100)}% of the disrupted trade going.` })

  const parts: [BusinessOutageResult['biggestPart'], number][] = [
    ['lost_profit', lostGrossProfit ?? 0],
    ['idle_labour', idleLabour],
    ['spoilage', spoilage],
    ['restart', restart],
  ]
  const top = parts.reduce((a, b) => (b[1] > a[1] ? b : a))
  const n = i.outagesPerYear
  return {
    ok: true,
    value: {
      hoursAffected,
      revenueAtRisk,
      lostSales,
      lostGrossProfit,
      directCosts: { idleLabour, spoilage, restart, total: directTotal },
      economicLoss,
      perYear: isNonNegative(n) && n > 0 ? { revenueAtRisk: revenueAtRisk * n, economicLoss: economicLoss != null ? economicLoss * n : null } : null,
      biggestPart: top[1] > 0 ? top[0] : null,
    },
    basis: 'customer_entered',
    assumptions,
    warnings,
  }
}

/**
 * Business presets (audit §19.3c): which inputs usually matter most for each
 * kind of business — prompts, not numbers. Every figure stays the owner's own.
 */
export const BUSINESS_PRESETS: { id: string; label: string; tips: string[]; spoilageLikely: boolean }[] = [
  { id: 'restaurant', label: 'Restaurant / cook shop', tips: ['Cooking and refrigeration both stop', 'Spoilage after a few hours can be large', 'Some customers come back later; walk-ins usually don’t'], spoilageLikely: true },
  { id: 'supermarket', label: 'Supermarket / grocery', tips: ['Chillers and freezers are the main exposure', 'Card machines and tills may stop even if the doors stay open'], spoilageLikely: true },
  { id: 'barbershop', label: 'Barbershop', tips: ['Clippers can run from a small battery', 'Booked clients often come back; walk-ins don’t'], spoilageLikely: false },
  { id: 'salon', label: 'Beauty salon', tips: ['Dryers and irons draw a lot of power', 'Appointments can be moved; count only what’s truly lost'], spoilageLikely: false },
  { id: 'pharmacy', label: 'Pharmacy', tips: ['Cold-chain medicines may have to be discarded', 'Dispensing systems and card machines may stop'], spoilageLikely: true },
  { id: 'office', label: 'Small office', tips: ['Staff time is usually the biggest cost', 'Internet and computers are small loads to back up'], spoilageLikely: false },
  { id: 'farm', label: 'Farm', tips: ['Water pumps and cooling for produce or animals', 'Losses can follow hours after power returns'], spoilageLikely: true },
  { id: 'cold_storage', label: 'Cold storage', tips: ['Stock loss after the temperature limit is the main exposure', 'Know how many hours your rooms hold temperature with doors shut'], spoilageLikely: true },
  { id: 'retail', label: 'Retail store', tips: ['Lighting, tills and card machines', 'Some shoppers return; impulse sales are lost'], spoilageLikely: false },
  { id: 'guesthouse', label: 'Guesthouse', tips: ['AC, water pumps and Wi-Fi drive complaints and refunds', 'Count refunds or discounts you give as lost sales'], spoilageLikely: false },
]
