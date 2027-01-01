import { fmt, type ShopProduct } from '@/lib/catalog'
import { CONVERSION_EFFICIENCY } from '@/lib/productInfo'
import { HOUSEHOLD_LIBRARY } from '@/lib/energyCheckup/applianceLibrary'
import { connectorsOf, deviceEnds, listedMah, listedWatts } from './compat'
import { costPer1000mAh } from './compare'

/**
 * Find My Power recommendation engine (audit §5.4). Takes the customer's
 * answers and the live catalogue and returns up to three picks — best
 * affordable, best match, best long-term value — each with why it was
 * chosen, what to expect, its limits, stock, alternatives and accessories.
 * When nothing we sell meets the need it says so, plainly.
 *
 * Everything is read from product listings (capacity, ports, listed output)
 * and the same published phone battery sizes as the rest of the shop.
 */

export type Goal = 'phone' | 'fast' | 'outage' | 'offgrid'
export type DeviceId = 'usbc_phone' | 'lightning_phone' | 'tablet' | 'laptop' | 'router' | 'fan' | 'lights' | 'fridge' | 'cpap' | 'tv'
export type Duration = 'hours' | 'day' | 'days'

export interface Answers {
  goal: Goal
  devices: DeviceId[]
  atOnce: 1 | 2 | 3
  duration: Duration
  portable: boolean
  budget: number | null
  fast: boolean
  emergency: boolean
  needAc: 'yes' | 'no' | 'unsure'
  hasSolar: 'none' | 'panel' | 'battery' | 'both'
}

/** mAh figures are the published battery sizes used across the shop (iPhone 15, Galaxy S24, iPad 10.9"). */
export const DEVICES: { id: DeviceId; label: string; short: string; ac: boolean; mah?: number; libraryId?: string }[] = [
  { id: 'usbc_phone', label: 'iPhone 15 or newer / Android phone', short: 'your phone', ac: false, mah: 4000 },
  { id: 'lightning_phone', label: 'iPhone 14 or older', short: 'your iPhone', ac: false, mah: 3349 },
  { id: 'tablet', label: 'Tablet / iPad', short: 'your tablet', ac: false, mah: 7606 },
  { id: 'laptop', label: 'Laptop', short: 'your laptop', ac: true },
  { id: 'router', label: 'Wi-Fi router', short: 'your router', ac: true },
  { id: 'fan', label: 'Fan', short: 'a fan', ac: true, libraryId: 'fans' },
  { id: 'lights', label: 'Lights', short: 'lights', ac: true },
  { id: 'tv', label: 'TV', short: 'a TV', ac: true, libraryId: 'tv' },
  { id: 'fridge', label: 'Fridge', short: 'a fridge', ac: true, libraryId: 'fridge' },
  { id: 'cpap', label: 'CPAP / medical device', short: 'a medical device', ac: true },
]

/** Typical running watts from the site's appliance reference table, when it has one. */
const typicalWatts = (d: DeviceId): number | null => {
  const id = DEVICES.find((x) => x.id === d)?.libraryId
  return (id && HOUSEHOLD_LIBRARY.find((a) => a.id === id)?.watts) || null
}

export interface Pick {
  role: 'affordable' | 'match' | 'value'
  title: string
  product: ShopProduct
  why: string[]
  performance: string
  limits: string[]
  stock: string
  alternatives: ShopProduct[]
  accessories: { product: ShopProduct; why: string }[]
}

export interface Recommendation {
  picks: Pick[]
  noFit: { reason: string; nextStep: string } | null
  notes: string[]
}

const CHARGES_FOR: Record<Duration, number> = { hours: 1, day: 1, days: 3 }

function stockText(p: ShopProduct): string {
  if (!p.inStock) return 'Sold out — join the restock list on the product page'
  if (p.stock != null && p.stock <= 5) return `In stock — only ${p.stock} left`
  return 'In stock'
}

export function needsAc(a: Answers): boolean {
  if (a.needAc === 'yes') return true
  // An outage with only phones and tablets to keep going needs no wall outlet.
  if ((a.goal === 'outage' || a.goal === 'offgrid') && !a.devices.length) return a.needAc !== 'no'
  return a.needAc !== 'no' && a.devices.some((d) => DEVICES.find((x) => x.id === d)?.ac)
}

/** mAh a pack needs (listed capacity) to give the asked-for charges, after conversion losses. */
export function requiredMah(a: Answers): number {
  const small = a.devices.map((d) => DEVICES.find((x) => x.id === d)?.mah).filter((m): m is number => !!m)
  const perRound = (small.length ? small : [4000]).slice(0, a.atOnce).reduce((s, m) => s + m, 0)
  return Math.round((perRound * CHARGES_FOR[a.duration]) / CONVERSION_EFFICIENCY)
}

function accessoriesFor(p: ShopProduct, a: Answers, catalog: ShopProduct[]): { product: ShopProduct; why: string }[] {
  const out: { product: ShopProduct; why: string }[] = []
  const pack = connectorsOf(p)
  const find = (re: RegExp) => catalog.find((x) => re.test(x.name) && x.inStock)
  if (a.devices.includes('lightning_phone') && !pack.includes('Lightning') && !(pack.includes('MagSafe'))) {
    const c = find(/to lightning cable/i)
    if (c) out.push({ product: c, why: 'Your iPhone has a Lightning port — this cable connects it to the USB-C output.' })
  }
  if (a.devices.includes('usbc_phone') && p.cat === 'powerbanks' && pack.includes('USB-C')) {
    const c = find(/braided usb-c cable/i)
    if (c) out.push({ product: c, why: 'If you don’t already have a USB-C to USB-C cable.' })
  }
  if (p.cat === 'powerbanks' && a.fast) {
    const w = find(/20W USB-C Fast Charger/i)
    if (w) out.push({ product: w, why: 'Refills the power bank itself faster from the wall.' })
  }
  if (a.goal === 'offgrid' && p.cat === 'stations' && !/solar panel/i.test(p.name) && a.hasSolar !== 'panel' && a.hasSolar !== 'both') {
    const s = catalog.find((x) => /solar panel/i.test(x.name))
    if (s) out.push({ product: s, why: 'Recharges the station without a wall outlet. Confirm the panel’s output suits the station’s solar input before relying on it.' })
  }
  return out
}

export function recommend(a: Answers, catalog: ShopProduct[]): Recommendation {
  const notes: string[] = []
  const ac = needsAc(a)

  // Pool by what the need physically requires.
  let pool = catalog.filter((p) => !/solar panel/i.test(p.name))
  if (ac) pool = pool.filter((p) => connectorsOf(p).includes('AC outlet'))
  else if (a.goal === 'fast') pool = pool.filter((p) => p.cat === 'chargers' || p.cat === 'powerbanks')
  else pool = pool.filter((p) => p.cat === 'powerbanks' || p.cat === 'stations')
  if (a.goal === 'phone' && !ac) pool = pool.filter((p) => p.cat === 'powerbanks')
  if (a.devices.includes('lightning_phone') && a.goal === 'fast') pool = pool.filter((p) => deviceEnds(p).includes('Lightning') || deviceEnds(p).includes('USB-C'))

  if (!pool.length) {
    return {
      picks: [],
      notes,
      noFit: {
        reason: ac ? 'Nothing we stock today has the AC outlets this needs.' : 'Nothing we stock today matches this need.',
        nextStep: 'Tell us what you’re trying to run and we’ll source the right equipment or point you to someone who can.',
      },
    }
  }

  // Hard limit we can check: an appliance whose TYPICAL running power is above
  // the largest listed AC output can't be recommended for, whatever the battery size.
  if (ac) {
    const best = Math.max(0, ...pool.map((p) => listedWatts(p) ?? 0))
    const over = a.devices.filter((d) => { const w = typicalWatts(d); return w != null && best > 0 && w > best })
    if (over.length) {
      const label = over.map((d) => `${DEVICES.find((x) => x.id === d)!.short} (typically about ${typicalWatts(d)} W running)`).join(' and ')
      return {
        picks: [],
        notes,
        noFit: {
          reason: `Our largest power station lists ${best} W of AC output — less than ${label}, before allowing for its starting surge. We won’t recommend something that can’t run it.`,
          nextStep: 'Check your appliance label in the backup calculator, or ask us about a larger battery system or solar with storage.',
        },
      }
    }
  }

  // Budget.
  const affordable = a.budget ? pool.filter((p) => p.price <= a.budget!) : pool
  if (!affordable.length) {
    const closest = [...pool].sort((x, y) => x.price - y.price)[0]
    return {
      picks: [],
      notes,
      noFit: { reason: `Nothing suitable comes in at or under ${fmt(a.budget!)}. The closest is the ${closest.name} at ${fmt(closest.price)}.`, nextStep: 'Raise the budget a little, or ask us about bulk or layaway options.' },
    }
  }

  const need = requiredMah(a)
  const isPack = (p: ShopProduct) => p.cat === 'powerbanks'
  const meets = (p: ShopProduct) => !isPack(p) || (listedMah(p) ?? 0) >= need
  const prefer = (p: ShopProduct) => {
    let s = 0
    if (p.inStock) s += 4
    if (a.fast && (listedWatts(p) ?? 0) >= 20) s += 2
    if (a.devices.some((d) => d === 'lightning_phone' || d === 'usbc_phone') && connectorsOf(p).includes('MagSafe') && !a.fast) s += 0.5
    if (!a.portable && p.cat === 'stations') s += 1
    return s
  }
  const meeting = affordable.filter(meets)
  if (isPack(affordable[0]) && !meeting.length) {
    const biggest = [...affordable].sort((x, y) => (listedMah(y) ?? 0) - (listedMah(x) ?? 0))[0]
    notes.push(`To cover that many charges you’d want roughly ${need.toLocaleString('en-JM')} mAh. The largest within budget is the ${biggest.name} (${biggest.cap}) — it will cover part of it. Two packs, or a power station, would cover the rest.`)
  }
  const candidates = meeting.length ? meeting : affordable

  const cheapest = [...candidates].sort((x, y) => x.price - y.price || prefer(y) - prefer(x))[0]
  const match = [...candidates].sort((x, y) => prefer(y) - prefer(x) || (listedMah(x) ?? 0) - (listedMah(y) ?? 0) || x.price - y.price)[0]
  const value = [...candidates].sort((x, y) => (costPer1000mAh(x) ?? x.price) - (costPer1000mAh(y) ?? y.price) || (listedMah(y) ?? 0) - (listedMah(x) ?? 0))[0]

  const perf = (p: ShopProduct): string => {
    const mah = listedMah(p)
    if (isPack(p) && mah) {
      const phones = a.devices.map((d) => DEVICES.find((x) => x.id === d)).filter((d) => d?.mah)
      const dev = phones[0] ?? { short: 'a typical phone', mah: 4000 }
      const charges = (mah * CONVERSION_EFFICIENCY) / (dev.mah ?? 4000)
      return `About ${charges >= 1 ? charges.toFixed(1) : charges.toFixed(2)} full charges of ${dev.short} from its listed ${p.cap} (battery maths, 65% after conversion losses).`
    }
    if (p.cat === 'stations' && !connectorsOf(p).includes('AC outlet')) return `Rated ${listedWatts(p) ?? 'an unconfirmed'} W in total across its USB ports${mah ? `: about ${Math.floor((mah * CONVERSION_EFFICIENCY) / 4000)} full charges of a typical phone after conversion losses` : ''}.`
    if (p.cat === 'stations') return `Lists ${listedWatts(p) ?? 'an unconfirmed'} W of AC output. How long it lasts depends on what you plug in — use the backup calculator on its product page.`
    const w = listedWatts(p)
    return w ? `Listed at up to ${w} W.` : 'See the product page for details.'
  }
  const limits = (p: ShopProduct): string[] => {
    const l: string[] = []
    if (isPack(p) && (listedMah(p) ?? 0) < need) l.push(`Short of the roughly ${need.toLocaleString('en-JM')} mAh your answers call for.`)
    if (!connectorsOf(p).includes('AC outlet') && p.cat !== 'chargers') l.push('No AC outlet — it charges USB devices only.')
    if (a.devices.includes('lightning_phone') && isPack(p) && !connectorsOf(p).includes('Lightning') && !connectorsOf(p).includes('MagSafe')) l.push('Needs a USB-C to Lightning cable for your iPhone.')
    if (p.cat === 'stations' && a.devices.includes('cpap')) l.push('Medical devices: confirm the exact wattage on your device and speak to its supplier before relying on battery backup.')
    if (p.cat === 'stations' && a.emergency) l.push('Verified surge and runtime figures are still being confirmed — check the product page before relying on it for medical equipment.')
    if (!p.inStock) l.push('Currently sold out.')
    return l
  }
  const build = (role: Pick['role'], title: string, p: ShopProduct, why: string[]): Pick => ({
    role,
    title,
    product: p,
    why,
    performance: perf(p),
    limits: limits(p),
    stock: stockText(p),
    alternatives: candidates.filter((x) => x.id !== p.id).slice(0, 2),
    accessories: accessoriesFor(p, a, catalog),
  })

  const picks: Pick[] = []
  picks.push(build('match', 'Best match', match, [
    meeting.includes(match) && isPack(match) ? `Covers the ~${need.toLocaleString('en-JM')} mAh your answers call for.` : 'Closest fit to what you told us.',
    ...(a.fast && (listedWatts(match) ?? 0) >= 20 ? ['Supports fast charging.'] : []),
    ...(connectorsOf(match).includes('MagSafe') ? ['Snaps onto MagSafe iPhones — no cable needed.'] : []),
  ]))
  if (cheapest.id !== match.id) picks.unshift(build('affordable', 'Best affordable option', cheapest, [`Lowest price that still meets the need: ${fmt(cheapest.price)}.`]))
  else picks[0].why.push('Also the lowest-priced option that meets the need.')
  if (value.id !== match.id && value.id !== cheapest.id) picks.push(build('value', 'Best long-term value', value, [`Lowest cost per 1,000 mAh (${fmt(Math.round(costPer1000mAh(value) ?? 0))}).`, 'More capacity for later — a second device, or a longer outage.']))
  else if (costPer1000mAh(value)) picks.find((p) => p.product.id === value.id)?.why.push('Also the best capacity for the money.')

  if (a.hasSolar === 'battery' || a.hasSolar === 'both') notes.push('You already have a battery — tell us its make and model and we’ll check what works with it before you buy.')
  if (a.emergency && !ac) notes.push('For outages, also see Storm Ready for a checklist and the backup calculator.')
  return { picks, noFit: null, notes }
}
