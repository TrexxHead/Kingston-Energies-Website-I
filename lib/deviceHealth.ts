// Products that actually carry a cell to degrade — everything else (cables,
// fixed chargers, adapters) gets a warranty/lifetime tracker instead.
const BATTERY_CATEGORIES = new Set(['POWERBANKS', 'STATIONS'])

export function hasBattery(category: string | null | undefined): boolean {
  return !!category && BATTERY_CATEGORIES.has(category)
}

const MS_PER_MONTH = 1000 * 60 * 60 * 24 * 30.44
export function monthsOwned(purchasedAt: Date): number {
  return Math.floor((Date.now() - purchasedAt.getTime()) / MS_PER_MONTH)
}

// Kingston Energies doesn't offer a blanket fixed-term warranty (see
// /legal/warranty) — every device gets a real 14-day replacement window plus
// whatever the manufacturer's own warranty is, which varies by brand and
// isn't something we can promise a specific length for. Never show a
// countdown implying Kingston guarantees N months of coverage.
export const RETURN_WINDOW_DAYS = 14

export function returnWindowDaysLeft(purchasedAt: Date): number {
  const daysSince = Math.floor((Date.now() - purchasedAt.getTime()) / 86400000)
  return Math.max(0, RETURN_WINDOW_DAYS - daysSince)
}
