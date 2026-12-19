import { type CalcResult, refuse, isNonNegative } from './result'

/**
 * Owning a car over several years (audit §14.7–14.9): energy from the EV
 * vs petrol comparison, plus servicing, insurance, tyres, purchase price
 * and resale — ONLY as the visitor enters them. Blank stays out and is
 * listed, so energy savings and ownership savings are never mixed up.
 */

export interface OwnedVehicle {
  id: 'petrol' | 'hybrid' | 'ev'
  label: string
  /** Energy cost a year (from evCostComparison). */
  energyPerYear: number
  purchase?: number
  servicingPerYear?: number
  insurancePerYear?: number
  tyresPerYear?: number
  /** Expected sale value at the end. */
  resale?: number
}
export interface OwnershipRow {
  id: OwnedVehicle['id']
  label: string
  energy: number
  running: number
  purchase: number
  resale: number
  total: number
  /** Items the visitor left blank. */
  missing: string[]
}
export interface OwnershipResult {
  years: number
  rows: OwnershipRow[]
  /** vs petrol: energy only, and everything entered. */
  vsPetrol: { id: OwnedVehicle['id']; energySaving: number; ownershipSaving: number; counted: string[] }[]
}

export function ownershipComparison(years: number, vehicles: OwnedVehicle[]): CalcResult<OwnershipResult> {
  if (!(years >= 1 && years <= 20)) return refuse('invalid_input', ['years'], 'Compare over 1–20 years.')
  if (!vehicles.some((v) => v.id === 'petrol')) return refuse('missing_input', ['vehicles'], 'The petrol car is the baseline.')
  const nn = (x: number | undefined) => (isNonNegative(x) ? x : 0)
  const rows: OwnershipRow[] = vehicles.map((v) => {
    const missing = [
      v.purchase == null ? 'purchase price' : null,
      v.servicingPerYear == null ? 'servicing' : null,
      v.insurancePerYear == null ? 'insurance' : null,
      v.tyresPerYear == null ? 'tyres' : null,
      v.resale == null ? 'resale value' : null,
    ].filter((x): x is string => !!x)
    const energy = v.energyPerYear * years
    const running = (nn(v.servicingPerYear) + nn(v.insurancePerYear) + nn(v.tyresPerYear)) * years
    const purchase = nn(v.purchase)
    const resale = nn(v.resale)
    return { id: v.id, label: v.label, energy, running, purchase, resale, total: energy + running + purchase - resale, missing }
  })
  const petrol = rows.find((r) => r.id === 'petrol')!
  const missing = [...new Set(rows.flatMap((r) => r.missing))]
  // Compare like with like: an item counts only when it's entered for BOTH cars in the pair.
  const P = vehicles.find((v) => v.id === 'petrol')!
  const ITEMS: { key: keyof OwnedVehicle; name: string; perYear: boolean; sign: 1 | -1 }[] = [
    { key: 'purchase', name: 'purchase price', perYear: false, sign: 1 },
    { key: 'servicingPerYear', name: 'servicing', perYear: true, sign: 1 },
    { key: 'insurancePerYear', name: 'insurance', perYear: true, sign: 1 },
    { key: 'tyresPerYear', name: 'tyres', perYear: true, sign: 1 },
    { key: 'resale', name: 'resale value', perYear: false, sign: -1 },
  ]
  const vsPetrol = vehicles
    .filter((v) => v.id !== 'petrol')
    .map((v) => {
      const both = ITEMS.filter((it) => isNonNegative(P[it.key] as number | undefined) && isNonNegative(v[it.key] as number | undefined))
      const energySaving = (P.energyPerYear - v.energyPerYear) * years
      const other = both.reduce((s, it) => s + it.sign * ((P[it.key] as number) - (v[it.key] as number)) * (it.perYear ? years : 1), 0)
      return { id: v.id, energySaving, ownershipSaving: energySaving + other, counted: both.map((it) => it.name) }
    })
  return {
    ok: true,
    value: {
      years,
      rows,
      vsPetrol,
    },
    basis: 'customer_entered',
    assumptions: [{ id: 'own.flat', description: `Prices and costs stay as entered for all ${years} years; nothing is discounted.`, value: years }],
    warnings: missing.length ? [`Not included where left blank: ${missing.join(', ')}. Fill the same items for each car to compare like with like.`] : [],
  }
}
