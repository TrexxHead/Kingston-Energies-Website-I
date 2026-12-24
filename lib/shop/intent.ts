import type { Category, ShopProduct } from '@/lib/catalog'
import { fuzzyScore } from '@/lib/search'
import { connectorsOf, deviceEnds, deviceFromText, listedMah, servesConnector, type DeviceMatch } from './compat'

/**
 * Needs-based shop search (audit §5.1). Reads a plain-language query such
 * as "charger for iPhone 15", "power bank under J$6,000" or "something to
 * keep my Wi-Fi working" into filters, and says what it understood so the
 * customer can correct it. It narrows the catalogue; it never claims a
 * product can do something its listing doesn't say.
 */

export type Need = 'backup' | 'solar' | 'charge'

export interface ShopIntent {
  maxPrice: number | null
  minMah: number | null
  device: DeviceMatch | null
  categories: Category[] | null
  need: Need | null
  /** Appliance the customer named for backup, e.g. "refrigerator". */
  appliance: string | null
  wireless: boolean
  /** Words left after removing what was understood — matched against names. */
  rest: string
  /** Human-readable chips: what we understood. */
  understood: string[]
}

const APPLIANCES: [RegExp, string][] = [
  [/\b(wi-?fi|router|modem|internet)\b/, 'Wi-Fi router'],
  [/\b(fridge|refrigerator)\b/, 'refrigerator'],
  [/\bfreezer\b/, 'freezer'],
  [/\b(cpap|oxygen|medical)\b/, 'medical device'],
  [/\b(fan|fans)\b/, 'fan'],
  [/\b(tv|television)\b/, 'TV'],
  [/\b(laptop|computer)\b/, 'laptop'],
  [/\b(light|lights|lamp|bulb)s?\b/, 'lights'],
]

const STOP = new Set(['a', 'an', 'the', 'for', 'my', 'to', 'of', 'and', 'with', 'something', 'that', 'can', 'keep', 'working', 'running', 'on', 'during', 'outage', 'outages', 'blackout', 'need', 'i', 'want', 'good', 'best', 'cheap', 'under', 'below', 'less', 'than', 'max', 'maximum', 'budget', 'jmd', 'j$', 'phone', 'power', 'it'])

function parsePrice(t: string): { value: number; match: string } | null {
  const m = t.match(/(?:under|below|less than|max(?:imum)?|budget(?: of)?|up to|<)\s*(?:j\$|jmd|\$)?\s*([\d,.]+)\s*(k\b)?/)
  if (!m) return null
  let v = parseFloat(m[1].replace(/,/g, ''))
  if (m[2]) v *= 1000
  return Number.isFinite(v) && v > 0 ? { value: v, match: m[0] } : null
}

export function parseShopQuery(raw: string): ShopIntent {
  let t = ` ${raw.toLowerCase().trim()} `
  const understood: string[] = []
  const out: ShopIntent = { maxPrice: null, minMah: null, device: null, categories: null, need: null, appliance: null, wireless: false, rest: '', understood }

  const price = parsePrice(t)
  if (price) {
    out.maxPrice = price.value
    understood.push(`Up to J$${price.value.toLocaleString('en-JM')}`)
    t = t.replace(price.match, ' ')
  }

  const mah = t.match(/([\d,]{4,7})\s*mah/)
  if (mah) {
    out.minMah = parseInt(mah[1].replace(/,/g, ''), 10)
    understood.push(`At least ${out.minMah.toLocaleString('en-JM')} mAh`)
    t = t.replace(mah[0], ' ')
  }

  out.device = deviceFromText(t)
  if (out.device) {
    understood.push(`Fits ${out.device.device} (${out.device.connector})`)
    t = t.replace(/iphone\s*\d{0,2}(\s*(pro|max|plus|mini))*|samsung|galaxy|\bs2\d\b|pixel|android|ipad/g, ' ')
  }

  if (/\b(wireless|magsafe|magnetic)\b/.test(t)) {
    out.wireless = true
    understood.push('Wireless / MagSafe')
    t = t.replace(/\b(wireless|magsafe|magnetic)\b/g, ' ')
  }

  for (const [re, label] of APPLIANCES) {
    if (re.test(t)) {
      out.appliance = label
      t = t.replace(re, ' ')
      break
    }
  }
  const backupWords = /\b(backup|back-up|outage|blackout|light gone|power cut|generator|power station|home power)\b/
  if (out.appliance && out.appliance !== 'lights' && out.appliance !== 'laptop') out.need = 'backup'
  if (backupWords.test(t)) {
    out.need = 'backup'
    t = t.replace(backupWords, ' ')
  }
  if (/\bsolar|panel\b/.test(t)) {
    out.need = 'solar'
    t = t.replace(/\bsolar|panel\b/g, ' ')
  }

  // Category words.
  const cats: Category[] = []
  if (/\b(power ?banks?|portable charger|battery pack)\b/.test(t)) { cats.push('powerbanks'); t = t.replace(/\b(power ?banks?|portable charger|battery pack)\b/g, ' ') }
  if (/\b(chargers?|plug|adapter|brick)\b/.test(t)) { cats.push('chargers', 'components'); t = t.replace(/\b(chargers?|plug|adapter|brick)\b/g, ' ') }
  if (/\b(cables?|cords?|wires?)\b/.test(t)) { cats.push('components'); t = t.replace(/\b(cables?|cords?|wires?)\b/g, ' ') }
  if (out.need === 'backup' || out.need === 'solar') cats.push('stations')
  if (cats.length) out.categories = [...new Set(cats)]
  if (out.need === 'backup') understood.push(out.appliance ? `Backup power for a ${out.appliance}` : 'Backup power during outages')
  else if (out.need === 'solar') understood.push('Solar')
  else if (out.appliance) understood.push(`For a ${out.appliance}`)
  if (cats.includes('powerbanks') && !understood.some((u) => u.startsWith('Backup'))) understood.push('Power banks')
  else if (cats.includes('chargers') && out.need !== 'backup') understood.push('Chargers & adapters')
  else if (cats.includes('components') && !cats.includes('chargers')) understood.push('Cables')

  out.rest = t.split(/\s+/).filter((w) => w && !STOP.has(w) && !/^[\d,.]+$/.test(w)).join(' ')
  return out
}

/** True when the query was understood as a need rather than a product name. */
export const isIntent = (i: ShopIntent) => i.understood.length > 0

/** Appliances that charge over USB; everything else named in APPLIANCES needs a wall outlet or its own supply. */
const USB_OK = new Set(['laptop', 'lights'])
/** True when the appliance the customer named can't run from a product without a wall outlet. */
export const needsOutlet = (i: ShopIntent) => i.appliance != null && !USB_OK.has(i.appliance)

/** Apply an intent to the catalogue: filter, then rank by name match on any words left. */
export function applyIntent(products: ShopProduct[], intent: ShopIntent): ShopProduct[] {
  const kept = products.filter((p) => {
    if (intent.maxPrice != null && p.price > intent.maxPrice) return false
    if (intent.categories && !intent.categories.includes(p.cat)) return false
    const isPanel = /solar panel/i.test(p.name)
    if (intent.need === 'backup' && isPanel) return false
    // Never answer "for my fridge" with something that has no wall outlet.
    if (needsOutlet(intent) && !connectorsOf(p).includes('AC outlet')) return false
    if (intent.need === 'solar' && p.cat === 'stations' && !isPanel && !/solar/i.test(p.spec)) return false
    if (intent.minMah != null) {
      const mah = listedMah(p)
      if (mah == null || mah < intent.minMah) return false
    }
    if (intent.wireless && !connectorsOf(p).includes('MagSafe')) return false
    if (intent.device && (p.cat === 'powerbanks' || p.cat === 'chargers' || p.cat === 'components')) {
      if (!servesConnector(p, intent.device.connector, intent.device.magsafe) && !(intent.device.connector === 'Lightning' && p.cat === 'chargers' && connectorsOf(p).includes('USB-C'))) return false
    }
    if (intent.device && !intent.categories && (p.cat === 'stations' || p.cat === 'accessories')) return false
    return true
  })
  if (!intent.rest) return kept
  return kept
    .map((p) => ({ p, s: Math.max(fuzzyScore(intent.rest, p.name), fuzzyScore(intent.rest, p.spec), ...(p.tags ?? []).map((t) => fuzzyScore(intent.rest, t))) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.p)
}

/** One-line explanation of why a product is in an intent's results. */
export function intentReason(p: ShopProduct, intent: ShopIntent): string | null {
  if (intent.device && (p.cat === 'chargers' || p.cat === 'components' || p.cat === 'powerbanks')) {
    const cs = deviceEnds(p)
    if (cs.includes(intent.device.connector)) return `${intent.device.connector} — fits ${intent.device.device}`
    if (intent.device.magsafe && cs.includes('MagSafe')) return `MagSafe — snaps onto ${intent.device.device}`
    if (cs.includes('USB-C') && intent.device.connector === 'Lightning') return `USB-C charger — pair it with a USB-C to Lightning cable`
  }
  if (intent.need === 'backup' && p.cat === 'stations') return !connectorsOf(p).includes('AC outlet') ? 'Charges phones, tablets and laptops. It has no wall outlet' : 'Check how long it would run your devices on the product page'
  return null
}
