import { ageInDays } from '@/lib/net/loadState'
import type { RefKind } from './types'

/**
 * How long after staff last checked its source a published record should be
 * shown as possibly out of date (audit §24.3 "stale"). It is still used —
 * it is the approved figure — but the page says when it was last checked.
 * Pump prices change weekly; tariffs and operator prices far less often.
 */
export const REVIEW_AFTER_DAYS: Record<RefKind, number> = {
  fuel_price: 14,
  charging_price: 120,
  lender_offer: 90,
  install_price: 180,
  tariff: 365,
  shelter_list: 365,
}

export interface Freshness {
  stale: boolean
  ageDays: number | null
  checkedOn: string | null
}

export function recordFreshness(kind: RefKind, retrievedAt: string | null | undefined, now: Date = new Date()): Freshness {
  const ageDays = ageInDays(retrievedAt, now)
  return { stale: ageDays != null && ageDays > REVIEW_AFTER_DAYS[kind], ageDays, checkedOn: retrievedAt ?? null }
}
