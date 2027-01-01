import type { ShopProduct } from '@/lib/catalog'
import { parseMah } from '@/lib/productInfo'

/**
 * Connector and capacity facts read from a product's own listing fields
 * (name, spec line, ports). Used for shop filters, needs-based search and
 * the product page's compatibility block. Nothing here is invented: a
 * product whose listing doesn't name a connector simply has none listed.
 */

export type Connector = 'USB-C' | 'USB-A' | 'Lightning' | 'MagSafe' | 'Micro-USB' | 'AC outlet'

export const CONNECTORS: Connector[] = ['USB-C', 'Lightning', 'MagSafe', 'USB-A', 'Micro-USB', 'AC outlet']

export function connectorsOf(p: Pick<ShopProduct, 'name' | 'spec' | 'ports'>): Connector[] {
  const text = `${p.name} ${p.spec} ${p.ports ?? ''}`.toLowerCase()
  const out = new Set<Connector>()
  if (/usb-?c|type-?c|\bpd\b/.test(text)) out.add('USB-C')
  if (/usb-?a\b/.test(text)) out.add('USB-A')
  if (/lightning/.test(text)) out.add('Lightning')
  if (/magsafe|magnetic wireless/.test(text)) out.add('MagSafe')
  if (/\bmicro\b/.test(text)) out.add('Micro-USB')
  if (/\bac\b/.test(text)) out.add('AC outlet')
  return CONNECTORS.filter((c) => out.has(c))
}

/** Highest wattage named in the listing (e.g. "20W PD", "22.5W USB-C"), else the rated output. */
export function listedWatts(p: Pick<ShopProduct, 'spec' | 'speed' | 'outputWatts' | 'cat'>): number | null {
  if (p.outputWatts) return p.outputWatts
  if (p.cat === 'stations') return null
  const nums = `${p.spec} ${p.speed ?? ''}`.match(/(\d+(?:\.\d+)?)\s*w\b/gi)?.map((m) => parseFloat(m)) ?? []
  return nums.length ? Math.max(...nums) : null
}

export function listedMah(p: Pick<ShopProduct, 'cap'>): number | null {
  return parseMah(p.cap)
}

/** The price a customer actually pays today (first variant = the listed price). */
export const priceOf = (p: Pick<ShopProduct, 'price'>) => p.price

/**
 * Which connector a phone or tablet uses. General, public facts only:
 * iPhone 5 to iPhone 14 use Lightning, iPhone 15 onwards use USB-C, and
 * current Android phones use USB-C. MagSafe works with iPhone 12 onwards.
 */
export interface DeviceMatch {
  device: string
  connector: Connector
  magsafe: boolean
  note: string
}

export function deviceFromText(text: string): DeviceMatch | null {
  const t = text.toLowerCase()
  const iphone = t.match(/iphone\s*(\d{1,2})/)
  if (iphone) {
    const gen = parseInt(iphone[1], 10)
    if (gen >= 15) return { device: `iPhone ${gen}`, connector: 'USB-C', magsafe: true, note: `iPhone ${gen} charges over USB-C and supports MagSafe.` }
    if (gen >= 5) return { device: `iPhone ${gen}`, connector: 'Lightning', magsafe: gen >= 12, note: `iPhone ${gen} uses a Lightning port${gen >= 12 ? ' and supports MagSafe' : ''}.` }
  }
  if (/\biphone\b/.test(t)) return { device: 'iPhone', connector: 'USB-C', magsafe: true, note: 'iPhone 15 and newer use USB-C; iPhone 14 and older use Lightning. Tell us the model for an exact match.' }
  const galaxy = t.match(/\b(samsung|galaxy|s2\d|a\d{2}|pixel|android|motorola|redmi|xiaomi|tecno|infinix)\b/)
  if (galaxy) return { device: galaxy[1].replace(/^s(2\d)$/, 'Galaxy S$1').replace(/^./, (c) => c.toUpperCase()), connector: 'USB-C', magsafe: false, note: 'Current Android phones charge over USB-C.' }
  if (/\bipad\b/.test(t)) return { device: 'iPad', connector: 'USB-C', magsafe: false, note: 'Recent iPads use USB-C; some older models use Lightning. Check the port on yours.' }
  return null
}

/**
 * The connector(s) that meet the phone. A "USB-C to Lightning" cable or
 * charger has a USB-C end at the plug and a Lightning end at the phone.
 */
export function deviceEnds(p: Pick<ShopProduct, 'name' | 'spec' | 'ports'>): Connector[] {
  const text = `${p.name} ${p.spec}`.toLowerCase()
  if (/to lightning/.test(text)) return ['Lightning']
  return connectorsOf(p)
}

/** Does this product plug into (or charge) a device with the given connector? */
export function servesConnector(p: Pick<ShopProduct, 'name' | 'spec' | 'ports'>, c: Connector, magsafe = false): boolean {
  const cs = deviceEnds(p)
  if (cs.includes(c)) return true
  return magsafe && cs.includes('MagSafe')
}
