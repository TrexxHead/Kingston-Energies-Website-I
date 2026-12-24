import type { Product, ProductVariant } from '@/lib/catalog'

/**
 * Product variants (audit KE-011). A variant is a capacity/model option on a
 * catalog product. The rules, used by the product page, the cart and the
 * server's price and stock checks alike:
 *
 *  - The BASE variant is the one the catalog product itself describes (same
 *    capacity, else the first). It is the physical item the product's
 *    database row tracks, so it takes the product's live price (including a
 *    sale) and the product's stock.
 *  - Any OTHER variant keeps its own catalog price, and its stock is not
 *    tracked anywhere — it is unknown, never borrowed from the base.
 *  - A variant line in the cart is named "Product name (Variant label)".
 */

export function baseVariantIndex(p: Pick<Product, 'cap' | 'variants'>): number {
  const vs = p.variants ?? []
  if (!vs.length) return -1
  const byCap = p.cap ? vs.findIndex((v) => v.cap === p.cap) : -1
  return byCap >= 0 ? byCap : 0
}

export function isBaseVariant(p: Pick<Product, 'cap' | 'variants'>, v: ProductVariant): boolean {
  const i = baseVariantIndex(p)
  return i >= 0 && p.variants![i].label === v.label
}

/** The product's variants with the base one priced from the live (database) price. */
export function resolveVariants(p: Pick<Product, 'cap' | 'variants'>, livePrice: number): ProductVariant[] | undefined {
  if (!p.variants?.length) return p.variants
  const base = baseVariantIndex(p)
  return p.variants.map((v, i) => (i === base ? { ...v, price: livePrice } : v))
}

export function variantLineName(productName: string, v: ProductVariant): string {
  return `${productName} (${v.label})`
}

/** "Charmast 10,400 (20,000mAh)" → { baseName: 'Charmast 10,400', label: '20,000mAh' }. */
export function parseVariantLine(lineName: string): { baseName: string; label: string } | null {
  const m = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(lineName.trim())
  return m ? { baseName: m[1], label: m[2].trim() } : null
}

/**
 * The product's one-line spec with the capacity swapped for the variant's
 * ("10,400MAH · DIGITAL DISPLAY" → "20,000MAH · DIGITAL DISPLAY"). Only the
 * capacity is changed — nothing else about the variant is known.
 */
export function variantSpec(p: Pick<Product, 'spec' | 'cap'>, v: ProductVariant): string {
  if (!v.cap || !p.cap || v.cap === p.cap) return p.spec
  const esc = p.cap.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return p.spec.replace(new RegExp(esc, 'gi'), (hit) => (hit === hit.toUpperCase() ? v.cap!.toUpperCase() : v.cap!))
}
