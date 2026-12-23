import type { ShopProduct } from '@/lib/catalog'
import { connectorsOf, deviceEnds, listedMah, listedWatts, type Connector } from './compat'

/**
 * Shop filters (audit §5.1). A filter is offered only when the products in
 * view carry that data AND it would actually split them — no empty or
 * one-option filters, and nothing guessed for products whose listing is
 * silent (those simply don't match a narrowing filter).
 */

export interface FacetState {
  maxPrice: number | null
  inStock: boolean
  brand: string | null
  connector: Connector | null
  capacity: string | null
  watts: string | null
  magsafe: boolean
}

export const EMPTY_FACETS: FacetState = { maxPrice: null, inStock: false, brand: null, connector: null, capacity: null, watts: null, magsafe: false }

interface Band { id: string; label: string; test: (n: number) => boolean }

export const CAPACITY_BANDS: Band[] = [
  { id: 'lt10', label: 'Under 10,000 mAh', test: (n) => n < 10000 },
  { id: '10-15', label: '10,000–15,000 mAh', test: (n) => n >= 10000 && n < 15000 },
  { id: '15-25', label: '15,000–25,000 mAh', test: (n) => n >= 15000 && n < 25000 },
  { id: '25+', label: '25,000 mAh or more', test: (n) => n >= 25000 },
]

export const WATT_BANDS: Band[] = [
  { id: 'lt20', label: 'Under 20 W', test: (n) => n < 20 },
  { id: '20-30', label: '20–30 W', test: (n) => n >= 20 && n <= 30 },
  { id: '30+', label: 'Over 30 W', test: (n) => n > 30 },
]

export const PRICE_STEPS = [3000, 6000, 10000, 20000]

export interface FacetOptions {
  prices: number[]
  stock: boolean
  brands: string[]
  connectors: Connector[]
  capacities: Band[]
  watts: Band[]
  magsafe: boolean
}

const splits = <T,>(values: T[], all: number) => values.length > 0 && values.length < all

export function facetOptions(products: ShopProduct[]): FacetOptions {
  const n = products.length
  const prices = PRICE_STEPS.filter((s) => splits(products.filter((p) => p.price <= s), n))
  const brands = [...new Set(products.map((p) => p.brand?.trim()).filter((b): b is string => !!b))].sort()
  const conns = new Set<Connector>()
  for (const p of products) for (const c of deviceEnds(p)) conns.add(c)
  const connectors = [...conns].filter((c) => splits(products.filter((p) => deviceEnds(p).includes(c)), n))
  const mahs = products.map(listedMah).filter((x): x is number => x != null)
  const capacities = mahs.length >= 2 ? CAPACITY_BANDS.filter((b) => splits(products.filter((p) => { const m = listedMah(p); return m != null && b.test(m) }), n)) : []
  const ws = products.map(listedWatts).filter((x): x is number => x != null)
  const watts = ws.length >= 2 ? WATT_BANDS.filter((b) => splits(products.filter((p) => { const w = listedWatts(p); return w != null && b.test(w) }), n)) : []
  const mag = products.filter((p) => connectorsOf(p).includes('MagSafe'))
  return {
    prices,
    stock: splits(products.filter((p) => p.inStock), n),
    brands: brands.length >= 2 ? brands : [],
    connectors,
    capacities: capacities.length >= 2 ? capacities : [],
    watts: watts.length >= 2 ? watts : [],
    magsafe: splits(mag, n),
  }
}

export function applyFacets(products: ShopProduct[], f: FacetState): ShopProduct[] {
  return products.filter((p) => {
    if (f.maxPrice != null && p.price > f.maxPrice) return false
    if (f.inStock && !p.inStock) return false
    if (f.brand && p.brand?.trim() !== f.brand) return false
    if (f.connector && !deviceEnds(p).includes(f.connector)) return false
    if (f.magsafe && !connectorsOf(p).includes('MagSafe')) return false
    if (f.capacity) {
      const b = CAPACITY_BANDS.find((x) => x.id === f.capacity)
      const m = listedMah(p)
      if (!b || m == null || !b.test(m)) return false
    }
    if (f.watts) {
      const b = WATT_BANDS.find((x) => x.id === f.watts)
      const w = listedWatts(p)
      if (!b || w == null || !b.test(w)) return false
    }
    return true
  })
}

export const activeFacetCount = (f: FacetState) =>
  [f.maxPrice != null, f.inStock, !!f.brand, !!f.connector, !!f.capacity, !!f.watts, f.magsafe].filter(Boolean).length
