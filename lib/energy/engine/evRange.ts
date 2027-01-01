import { type CalcResult, type Assumption, refuse, isPositive } from './result'

/**
 * Usable range for an owner (audit §16.3): usable kWh × battery health ×
 * (1 − reserve) ÷ energy use. Uses the USABLE capacity when the owner gives
 * it; otherwise the nominal size, said plainly (real usable is a little
 * lower). Health and reserve are the owner's figures; blank means not
 * applied, and the result says so.
 */
export interface RangeInput {
  usableKwh?: number
  nominalKwh?: number
  healthPct?: number
  reservePct?: number
  /** kWh per 100 km including charging losses (from the car or EPA). */
  kwhPer100km: number
}
export interface RangeResult {
  km: number
  energyKwh: number
  capacityBasis: 'usable' | 'nominal'
}

export function usableRange(i: RangeInput): CalcResult<RangeResult> {
  const cap = isPositive(i.usableKwh) ? i.usableKwh : isPositive(i.nominalKwh) ? i.nominalKwh : null
  if (cap == null) return refuse('missing_input', ['usableKwh'], 'Add the battery size to see the range.')
  if (!isPositive(i.kwhPer100km)) return refuse('missing_input', ['kwhPer100km'], 'Add the energy use (kWh per 100 km) to see the range.')
  const health = i.healthPct != null && i.healthPct > 0 ? Math.min(100, i.healthPct) / 100 : 1
  const reserve = i.reservePct != null ? Math.min(50, Math.max(0, i.reservePct)) / 100 : 0
  const energy = cap * health * (1 - reserve)
  const assumptions: Assumption[] = []
  const warnings: string[] = []
  if (!isPositive(i.usableKwh)) warnings.push('Uses the nominal battery size — the usable capacity is a little lower, so real range is a little less.')
  if (i.healthPct == null) warnings.push('Battery health not entered — assumes the battery as new.')
  else assumptions.push({ id: 'range.health', description: `Battery health ${Math.round(health * 100)}% (your figure).`, value: health })
  if (reserve > 0) assumptions.push({ id: 'range.reserve', description: `${Math.round(reserve * 100)}% kept in reserve.`, value: reserve })
  return {
    ok: true,
    value: { km: (energy / i.kwhPer100km) * 100, energyKwh: energy, capacityBasis: isPositive(i.usableKwh) ? 'usable' : 'nominal' },
    basis: 'customer_entered',
    assumptions,
    warnings,
  }
}
