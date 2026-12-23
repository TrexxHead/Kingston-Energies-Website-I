import { capacityWh, type ShopProduct } from '@/lib/catalog'
import { runtime } from '@/lib/energy/engine/battery'
import { HOUSEHOLD_LIBRARY } from '@/lib/energyCheckup/applianceLibrary'
import { BENCHMARK_DEVICES } from '@/lib/productInfo'
import { connectorsOf, listedWatts } from '@/lib/shop/compat'

/**
 * The homepage question: "the light is gone for N hours, what do you want to
 * keep on?" Adds up the energy those things use and checks it against what we
 * actually stock. Battery losses come from the energy engine; appliance
 * wattages are the site's typical figures. When nothing on the shelf can do
 * it, the answer says so.
 */

export type KeepId = 'phone' | 'tablet' | 'router' | 'fan' | 'tv' | 'fridge'
type KeepItem = { id: KeepId; label: string; plug: 'usb' | 'wall'; wh: (hours: number) => number; watts: number }

const typical = (id: string) => HOUSEHOLD_LIBRARY.find((a) => a.id === id)!
const mah = (name: RegExp) => BENCHMARK_DEVICES.find((d) => name.test(d.name))!.mah
/** One full charge a day, by published battery size at the usual 3.7 V a cell. */
const perCharge = (m: number) => (hours: number) => ((m * 3.7) / 1000) * Math.ceil(hours / 24)
const steady = (id: string, share = 1) => (hours: number) => typical(id).watts! * share * hours
const fridge = typical('fridge')

export const KEEP_ITEMS: KeepItem[] = [
  { id: 'phone', label: 'Phone', plug: 'usb', wh: perCharge(mah(/S24/)), watts: 0 },
  { id: 'tablet', label: 'Tablet', plug: 'usb', wh: perCharge(mah(/iPad/)), watts: 0 },
  { id: 'router', label: 'Wi-Fi', plug: 'wall', wh: steady('wifiRouter'), watts: typical('wifiRouter').watts! },
  { id: 'fan', label: 'Fan', plug: 'wall', wh: steady('fans'), watts: typical('fans').watts! },
  { id: 'tv', label: 'TV', plug: 'wall', wh: steady('tv'), watts: typical('tv').watts! },
  // The compressor cycles: it runs for about 10 of every 24 hours.
  { id: 'fridge', label: 'Fridge', plug: 'wall', wh: steady('fridge', fridge.defaultHoursPerDay / 24), watts: fridge.watts! },
]

export interface KeepOnPlan {
  /** Energy the chosen things use over the outage, Wh. */
  needWh: number
  /** Power if all the plug-in things run at once, W (0 when it is only USB charging). */
  watts: number
  needsWall: boolean
  /** Cheapest in-stock product that covers it with the cautious estimate. */
  product: ShopProduct | null
  /** Share of that product's cautious deliverable energy this would use, 0–1. */
  share: number | null
}

export function planKeepOn(ids: KeepId[], hours: number, catalog: ShopProduct[]): KeepOnPlan | null {
  const items = KEEP_ITEMS.filter((i) => ids.includes(i.id))
  if (!items.length || !(hours > 0)) return null
  const needWh = items.reduce((s, i) => s + i.wh(hours), 0)
  const watts = items.reduce((s, i) => s + i.watts, 0)
  const needsWall = items.some((i) => i.plug === 'wall')

  const fits = catalog.flatMap((p) => {
    const cap = capacityWh(p)
    if (!p.inStock || !cap || (p.cat !== 'powerbanks' && p.cat !== 'stations')) return []
    if (needsWall && (!connectorsOf(p).includes('AC outlet') || (listedWatts(p) ?? 0) < watts)) return []
    const avg = needWh / hours
    const r = runtime({ source: { capacityWh: { value: cap, basis: 'manufacturer' }, capacityBasis: 'nominal' }, outputPath: needsWall ? 'ac' : 'dc', averageLoadWatts: { low: avg, base: avg, high: avg }, loadBasis: 'assumed' })
    if (!r.ok || r.value.deliverableWh.low < needWh) return []
    return [{ p, share: needWh / r.value.deliverableWh.low }]
  })
  const best = fits.sort((a, b) => a.p.price - b.p.price)[0]
  return { needWh, watts, needsWall, product: best?.p ?? null, share: best?.share ?? null }
}

/** Rounded the way people say it: 18 Wh, 240 Wh, 1.4 kWh. */
export function energyText(wh: number): string {
  if (wh >= 1000) return `${(wh / 1000).toFixed(1)} kWh`
  return `${wh < 100 ? Math.round(wh) : Math.round(wh / 10) * 10} Wh`
}
