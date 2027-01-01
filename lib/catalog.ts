/** Format a price in Jamaican dollars, e.g. J$7,999. */
export const fmt = (n: number): string => 'J$' + n.toLocaleString()

export type Category = 'powerbanks' | 'chargers' | 'stations' | 'accessories' | 'components'
export type BadgeTone = 'green' | 'blue' | 'orange'

/** A selectable variant (e.g. capacity) that changes the product's price. */
export interface ProductVariant {
  label: string
  price: number
  cap?: string
}

export interface Product {
  id: string
  cat: Category
  name: string
  spec: string
  price: number
  image: string | null
  /** Additional detail-page photos (first is usually the same as `image`). */
  gallery?: string[]
  badge?: string
  badgeTone?: BadgeTone
  featured?: boolean
  cap?: string
  /** Energy printed on the label, in Wh. Preferred over working it out from mAh. */
  capWh?: number
  ports?: string
  speed?: string
  best?: string
  warranty?: string
  /** Rated max total output in watts (USB and any AC), from the manufacturer spec — never a surge/startup rating. */
  outputWatts?: number
  /** Capacity/model options selectable on the product page (changes price). */
  variants?: ProductVariant[]
}

const KE_WARRANTY = '14-day + manufacturer'

export const CATALOG: Product[] = [
  {
    id: 'pb10',
    cat: 'powerbanks',
    name: 'Charmast 10,400',
    spec: '10,400MAH · DIGITAL DISPLAY · USB-C & USB-A',
    price: 5500,
    image: '/images/charmast-1.jpg',
    gallery: ['/images/charmast-1.jpg', '/images/charmast-2.jpg', '/images/charmast-3.jpg', '/images/charmast-4.jpg', '/images/charmast-5.jpg', '/images/charmast-6.jpg', '/images/charmast-7.jpg'],
    badge: 'Best seller',
    badgeTone: 'orange',
    featured: true,
    cap: '10,400mAh',
    ports: 'USB-C · USB-A · Micro',
    best: 'Everyday carry',
    warranty: KE_WARRANTY,
    variants: [
      { label: '10,400mAh', price: 5500, cap: '10,400mAh' },
      { label: '20,000mAh', price: 11000, cap: '20,000mAh' },
    ],
  },
  {
    id: 'pbmag',
    cat: 'powerbanks',
    name: 'IFIDOL MagSafe Power Bank',
    spec: 'MAGSAFE · 12,000MAH · 20W USB-C',
    price: 8000,
    image: '/images/ifidol-1.jpg',
    gallery: ['/images/ifidol-1.jpg', '/images/ifidol-2.jpg', '/images/ifidol-3.jpg', '/images/ifidol-4.jpg', '/images/ifidol-5.jpg', '/images/ifidol-6.jpg'],
    badge: 'MagSafe',
    badgeTone: 'blue',
    featured: true,
    cap: '12,000mAh',
    capWh: 46.2,
    ports: 'USB-C · USB-A · MagSafe wireless',
    speed: '15W wireless · 20W USB-C · 22.5W USB-A',
    best: 'iPhone 12–16',
    warranty: KE_WARRANTY,
  },
  {
    id: 'pbug',
    cat: 'powerbanks',
    name: 'UGREEN 10,000',
    spec: 'MAGSAFE · 10,000MAH · MAGNETIC WIRELESS',
    price: 5500,
    image: '/images/ugreen-1.jpg',
    badge: 'MagSafe',
    badgeTone: 'blue',
    cap: '10,000mAh',
    ports: 'USB-C · MagSafe wireless',
    speed: '15W wireless',
    best: 'iPhone 12–16',
    warranty: KE_WARRANTY,
  },
  {
    id: 'pbmi',
    cat: 'powerbanks',
    name: 'MIADY 10,000',
    spec: '10,000MAH · 22.5W PD · COMPACT',
    price: 5500,
    image: '/images/miady-1.jpg',
    cap: '10,000mAh',
    ports: 'USB-C · USB-A',
    best: 'Everyday carry',
    warranty: KE_WARRANTY,
  },
  {
    id: 'pbot',
    cat: 'powerbanks',
    name: 'OtterBox 10,000 Leather',
    spec: '10,000MAH · PREMIUM · REPAIRABLE',
    price: 8000,
    image: '/images/otterbox-1.jpg',
    gallery: ['/images/otterbox-1.jpg', '/images/otterbox-2.jpg'],
    badge: 'Repairable',
    badgeTone: 'blue',
    cap: '10,000mAh',
    ports: 'USB-C · USB-A',
    best: 'Everyday carry',
    warranty: KE_WARRANTY,
  },
  {
    id: 'ch20',
    cat: 'chargers',
    name: '20W USB-C Fast Charger',
    spec: '20W PD · IPHONE & ANDROID',
    price: 3000,
    image: '/images/charger20-1.jpg',
    warranty: KE_WARRANTY,
  },
  {
    id: 'ch21',
    cat: 'chargers',
    name: 'USB-C to Lightning Charger 20W',
    spec: 'USB-C TO LIGHTNING · 20W PD',
    price: 3000,
    image: null,
    best: 'iPhone fast charge',
    warranty: KE_WARRANTY,
  },
  {
    id: 'chcab',
    cat: 'components',
    name: 'Braided USB-C Cable',
    spec: '6FT BRAIDED · USB-C TO USB-C · FAST CHARGE',
    price: 2500,
    image: '/images/charger-cable.jpg',
    warranty: KE_WARRANTY,
  },
  {
    id: 'cmp-lgt',
    cat: 'components',
    name: 'USB-C to Lightning Cable',
    spec: '6FT · USB-C TO LIGHTNING · FAST CHARGE',
    price: 1500,
    image: '/images/lightning-cable.jpg',
    warranty: KE_WARRANTY,
  },
  {
    id: 'cmp-adpt-w',
    cat: 'components',
    name: 'USB-C Wall Adapter, White',
    spec: 'USB-C POWER ADAPTER · WALL PLUG',
    price: 1500,
    image: null,
    warranty: KE_WARRANTY,
  },
  {
    id: 'cmp-adpt-b',
    cat: 'components',
    name: 'USB-C Wall Adapter, Black',
    spec: 'USB-C POWER ADAPTER · WALL PLUG',
    price: 1500,
    image: '/images/usb-c-adapter-black.jpg',
    warranty: KE_WARRANTY,
  },
  {
    id: 'st300',
    cat: 'stations',
    name: 'Anker Power Station',
    spec: '192WH · 2 USB-C + 2 USB-A · LIGHT',
    price: 25000,
    image: '/images/anker-1.jpg',
    badge: 'Flagship',
    badgeTone: 'green',
    cap: '60,000mAh',
    capWh: 192,
    ports: 'USB-C · USB-A',
    outputWatts: 87,
    best: 'Phones, tablets and laptops in an outage',
    warranty: KE_WARRANTY,
  },
  {
    id: 'solar',
    cat: 'stations',
    name: 'Litheli 100W Solar Panel',
    spec: '100W · FOLDABLE · IP54',
    price: 15000,
    image: '/images/litheli-1.jpg',
    gallery: ['/images/litheli-1.jpg', '/images/litheli-2.jpg', '/images/litheli-3.jpg', '/images/litheli-4.jpg', '/images/litheli-5.jpg', '/images/litheli-6.jpg', '/images/litheli-7.jpg'],
    badge: 'Solar-ready',
    badgeTone: 'green',
    cap: '100W',
    ports: 'USB-C · USB-A',
    best: 'Off-grid & camping',
    warranty: KE_WARRANTY,
  },
  {
    id: 'acst',
    cat: 'accessories',
    name: 'Nulaxy Phone Stand',
    spec: 'ALUMINIUM · FOLDABLE',
    price: 1500,
    image: '/images/nulaxy-1.jpg',
    gallery: ['/images/nulaxy-1.jpg', '/images/nulaxy-2.jpg', '/images/nulaxy-3.jpg'],
    warranty: KE_WARRANTY,
  },
  {
    id: 'acpo',
    cat: 'accessories',
    name: 'Tech Pouch',
    spec: 'WATER-RESISTANT ORGANIZER',
    price: 2499,
    image: '/images/pouch-1.jpg',
    gallery: ['/images/pouch-1.jpg', '/images/pouch-2.jpg', '/images/pouch-3.jpg'],
    warranty: KE_WARRANTY,
  },
]

/**
 * Nominal energy capacity in watt-hours, derived only from a real mAh spec
 * already on the product — never invented. Wh = mAh × 3.7 (standard li-ion
 * cell voltage) / 1000. Keyed off the "mAh" unit actually present in `cap`,
 * not the product's category — a solar panel's `cap` is a wattage rating
 * ("100W"), not a capacity, and would be silently misread as one if this
 * only checked that a `cap` string existed. Returns null when there's
 * nothing to derive it from — callers must treat null as "unknown," not
 * as zero.
 */
export function capacityWh(product: Pick<Product, 'cap' | 'capWh'>): number | null {
  if (product.capWh) return product.capWh
  if (!product.cap || !/mAh/i.test(product.cap)) return null
  const mAh = Number(product.cap.replace(/[^\d.]/g, ''))
  return Number.isFinite(mAh) && mAh > 0 ? (mAh * 3.7) / 1000 : null
}

/**
 * A catalog product merged with live operational data from the database
 * (price + stock). `stock: null` means the product isn't tracked in the DB yet.
 */
export interface SpecItem {
  label: string
  value: string
}

export interface ShopProduct extends Product {
  stock: number | null
  inStock: boolean
  /** Original price when a sale price is active (for strike-through display). */
  listPrice?: number
  /** Admin-managed CMS content overlaid from the database, when present. */
  shortDescription?: string
  longDescription?: string
  brand?: string
  weight?: string
  dimensions?: string
  tags?: string[]
  specs?: SpecItem[]
  features?: string[]
  /** Average review rating (1–5) and count, when the product has reviews. */
  rating?: number
  reviewCount?: number
}

export const CATEGORY_PILLS: { id: 'all' | Category; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'powerbanks', label: 'Power banks' },
  { id: 'chargers', label: 'Chargers' },
  { id: 'components', label: 'Cables & Adapters' },
  { id: 'stations', label: 'Power & Solar' },
  { id: 'accessories', label: 'Accessories' },
]

export const getProduct = (id: string): Product | undefined => CATALOG.find((p) => p.id === id)

/** Listing specs are stored in capitals ("10,400MAH · USB-C & USB-A"); this is how they read on the page. */
export function specText(spec: string): string {
  const KEEP: Record<string, string> = { mah: 'mAh', wh: 'Wh', w: 'W', 'usb-c': 'USB-C', 'usb-a': 'USB-A', usb: 'USB', ac: 'AC', dc: 'DC', pd: 'PD', qc: 'QC', led: 'LED', lcd: 'LCD', magsafe: 'MagSafe', gan: 'GaN', iphone: 'iPhone', ipad: 'iPad', lightning: 'Lightning', qi: 'Qi', mc4: 'MC4', android: 'Android' }
  const out = spec.split(/(\s+|·|\/)/).map((t) => {
    const l = t.toLowerCase()
    if (KEEP[l]) return KEEP[l]
    if (/^ip\d\d$/.test(l)) return l.toUpperCase()
    const m = l.match(/^([\d,.]+)(mah|wh|w|v|a|m|ft)$/)
    return m ? `${m[1]}${{ mah: ' mAh', wh: ' Wh', w: ' W', v: ' V', a: ' A' }[m[2]] ?? ` ${m[2]}`}` : l
  }).join('')
  return out.split(' · ').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).map((p) => (/^I(Phone|Pad)/.test(p) ? p.charAt(0).toLowerCase() + p.slice(1) : p)).join(', ')
}
