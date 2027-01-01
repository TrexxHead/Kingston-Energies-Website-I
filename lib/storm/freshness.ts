/**
 * How old storm information is (audit KE-018: stale weather data shows its
 * timestamp and a warning). NHC issues a full advisory every 6 hours and an
 * intermediate one every 3 hours while watches or warnings are up, so an
 * update more than 7 hours old means at least one has been missed — by NHC's
 * own feed, by our cache, or because this is a saved copy.
 */
export const NHC_UPDATE_STALE_HOURS = 7

export interface Freshness {
  /** Whole hours since the time given (0 for under an hour; null if the time can't be read). */
  hours: number | null
  stale: boolean
  /** "under an hour ago", "5 hours ago", "2 days ago". */
  ago: string | null
}

export function freshness(iso: string | null | undefined, now: Date = new Date(), staleAfterHours = NHC_UPDATE_STALE_HOURS): Freshness {
  const t = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(t)) return { hours: null, stale: false, ago: null }
  const hours = Math.max(0, Math.floor((now.getTime() - t) / 3_600_000))
  return { hours, stale: hours >= staleAfterHours, ago: agoText(hours) }
}

export function agoText(hours: number): string {
  if (hours < 1) return 'under an hour ago'
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} days ago`
}
