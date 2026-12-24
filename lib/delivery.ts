/**
 * Delivery rate table — the single source of truth for both the checkout
 * total (client display + server-side charge) and the public rate sheet at
 * /legal/delivery. Kingston and St. Andrew are always priced identically.
 */

import { isHoliday } from './holidays'
import { FREE_DELIVERY_THRESHOLD } from './pricing'

export type DeliveryMethod = 'standard' | 'express' | 'pickup'

// All 14 parishes, offered at checkout and wherever a delivery address is
// edited afterward. Each one's courier, price and timing come from the zone
// rules below — keep this the one list.
export const PARISHES = [
  'Kingston', 'St. Andrew', 'St. Catherine', 'Clarendon', 'Manchester', 'St. Elizabeth', 'Westmoreland',
  'Hanover', 'St. James', 'Trelawny', 'St. Ann', 'St. Mary', 'Portland', 'St. Thomas',
] as const
export type Parish = (typeof PARISHES)[number]
export const isParish = (p: unknown): p is Parish => typeof p === 'string' && (PARISHES as readonly string[]).includes(p)

const KINGSTON_ZONE = new Set(['Kingston', 'St. Andrew'])
const COURIER_ZONE = new Set(['Kingston', 'St. Andrew', 'St. Catherine'])

export interface PickupLocation {
  name: string
  address: string
}

export const PICKUP_LOCATIONS: PickupLocation[] = [
  { name: 'Webster Memorial United Church', address: '53 Halfway Tree Road' },
  { name: 'Summit, New Kingston', address: '16 Chelsea Avenue' },
]

/** Standard delivery is free when the items come to at least this (before discounts). */
export { FREE_DELIVERY_THRESHOLD }

/**
 * J$ delivery fee for a method + parish. Pickup is always free. Pass the
 * order's item subtotal (before discounts) so standard delivery is free at
 * or above FREE_DELIVERY_THRESHOLD, as the rate sheet promises.
 */
export function deliveryFee(method: DeliveryMethod, parish: string, itemsSubtotal?: number): number {
  if (method === 'pickup') return 0
  if (method === 'standard' && typeof itemsSubtotal === 'number' && itemsSubtotal >= FREE_DELIVERY_THRESHOLD) return 0
  return baseDeliveryFee(method, parish)
}

/** The rate-sheet price before any free-delivery threshold. */
export function baseDeliveryFee(method: DeliveryMethod, parish: string): number {
  if (method === 'pickup') return 0
  if (KINGSTON_ZONE.has(parish)) return method === 'standard' ? 800 : 1500
  if (parish === 'St. Catherine') return method === 'standard' ? 1500 : 2500
  // Every other parish ships islandwide via Knutsford Express.
  return method === 'standard' ? 700 : 1400
}

/** How much more to add for free standard delivery (0 when already free). */
export function freeDeliveryRemaining(itemsSubtotal: number): number {
  return Math.max(0, FREE_DELIVERY_THRESHOLD - itemsSubtotal)
}

/** True when the parish is served through Knutsford Express (collect at a branch). */
export function viaKnutsford(parish: string): boolean {
  return !COURIER_ZONE.has(parish)
}

/** Which courier actually fulfils a method + parish combination. */
export function deliveryCourier(method: DeliveryMethod, parish: string): string {
  if (method === 'pickup') return 'Pickup'
  return viaKnutsford(parish) ? 'Knutsford Express' : 'Kingston Energies courier'
}

/** Estimated timeframe shown next to the method in checkout. */
export function deliveryTimeframe(method: DeliveryMethod, parish: string): string {
  if (method === 'pickup') return 'Ready today'
  const kx = viaKnutsford(parish)
  if (method === 'express') return kx ? 'Next-day priority via Knutsford' : 'Next day'
  return kx ? '1–2 days via Knutsford' : '1–3 days'
}

/** Business days (min, max) for a method + parish — the same rules as deliveryTimeframe. */
export function deliveryBusinessDays(method: DeliveryMethod, parish: string): [number, number] {
  if (method === 'pickup') return [0, 0]
  if (method === 'express') return [1, 1]
  return viaKnutsford(parish) ? [1, 2] : [1, 3]
}

/** Adds business days (Mon–Fri, not a Jamaican public holiday) to a date. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from)
  let left = days
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    const wd = d.getDay()
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (wd !== 0 && wd !== 6 && !isHoliday(day)) left--
  }
  return d
}

/** "Thu 19 Dec – Mon 23 Dec" style estimated arrival, or null for pickup. */
export function estimatedArrival(method: DeliveryMethod, parish: string, from: Date = new Date()): string | null {
  if (method === 'pickup') return null
  const [a, b] = deliveryBusinessDays(method, parish)
  const f = (d: Date) => d.toLocaleDateString('en-JM', { weekday: 'short', day: 'numeric', month: 'short' })
  const lo = addBusinessDays(from, a)
  const hi = addBusinessDays(from, b)
  return a === b ? f(lo) : `${f(lo)} – ${f(hi)}`
}

/** What the customer needs to know about collecting or receiving the order. */
export function collectionNote(method: DeliveryMethod, parish: string): string {
  if (method === 'pickup') return 'Bring your order number and a photo ID. We’ll message you when it’s ready.'
  if (viaKnutsford(parish)) return 'Knutsford Express holds your parcel at the branch you choose. Bring a photo ID and your order number; the Knutsford fee is already in your total.'
  return 'Our courier calls before arriving. Someone needs to be there to receive it.'
}

/** Order-record line item label for the delivery charge (shown on invoices/admin/tracking). */
export function deliveryLineLabel(method: DeliveryMethod, parish: string): string {
  const courier = deliveryCourier(method, parish)
  const tier = method === 'express' ? 'Express' : 'Standard'
  return `Delivery: ${tier} (${courier}, ${parish})`
}

export interface ParsedShippingAddress {
  pickup: boolean
  pickupLocationIndex: number | null
  street: string
  parish: string
}

/**
 * Reverses the shippingAddress string an order was stored with — either
 * "Pickup: <location name>, <address>" or "<street>, <parish>" — back into
 * editable fields. Best-effort: a pickup address is matched against the
 * current PICKUP_LOCATIONS list by name; if it no longer matches (a pickup
 * location was renamed/removed since the order was placed), pickupLocationIndex
 * comes back null rather than a wrong guess.
 */
export function parseShippingAddress(shippingAddress: string | null | undefined): ParsedShippingAddress {
  const raw = (shippingAddress ?? '').trim()
  if (raw.startsWith('Pickup:')) {
    const rest = raw.slice('Pickup:'.length).trim()
    const idx = PICKUP_LOCATIONS.findIndex((loc) => rest.startsWith(loc.name))
    return { pickup: true, pickupLocationIndex: idx >= 0 ? idx : null, street: '', parish: '' }
  }
  const parts = raw.split(',').map((p) => p.trim())
  const parish = parts.length > 1 ? parts[parts.length - 1] : ''
  const street = parts.length > 1 ? parts.slice(0, -1).join(', ') : raw
  return { pickup: false, pickupLocationIndex: null, street, parish }
}

/**
 * Infers which delivery method an already-placed order used, from its
 * recorded line items (a "Delivery: Standard/Express (…)" manual line) and
 * its shippingAddress. Falls back to 'standard' when neither signal is
 * conclusive — a real address with no delivery line at all is unusual (fee
 * is always > 0 for a real delivery) but shouldn't leave the edit form with
 * no method selected.
 */
export function guessDeliveryMethod(items: { name: string }[], shippingAddress: string | null | undefined): DeliveryMethod {
  if ((shippingAddress ?? '').trim().startsWith('Pickup:')) return 'pickup'
  if (items.some((i) => i.name.startsWith('Delivery: Express'))) return 'express'
  return 'standard'
}
