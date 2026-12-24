import type { Product } from '@/lib/catalog'
import { isBaseVariant, variantLineName } from '@/lib/shop/variants'

/**
 * What a cart line is really worth and how many can be sold, worked out the
 * same way for the cart page (audit KE-022: the cart revalidates before
 * purchase) and for every checkout endpoint (lib/cartValidation.ts).
 * Pure — the database rows are passed in.
 */

export interface PriceRow {
  name: string
  price: number
  salePrice: number | null
  /** Units in stock; undefined/null when not tracked. */
  stock?: number | null
  catalogId?: string | null
}

export interface LineFacts {
  price: number
  /** null = not tracked (a catalog-only product, or a variant nobody counts) — never treated as zero. */
  stock: number | null
}

export interface CartLine {
  name: string
  price: number
  qty: number
}

export type LineIssue = 'unknown' | 'price_changed' | 'sold_out' | 'short'

export interface LineReview {
  name: string
  qty: number
  cartPrice: number
  /** The current price (absent for an unknown line). */
  price?: number
  /** Units available, when tracked. */
  available: number | null
  issues: LineIssue[]
}

const norm = (s: string) => s.trim().toLowerCase()
const effective = (r: PriceRow) => (r.salePrice != null && r.salePrice > 0 ? r.salePrice : r.price)

/**
 * Line name → current price and stock. Static catalog first, database second
 * (the database — with any sale price — wins on a name collision; among
 * duplicate database rows the first, i.e. oldest, wins, matching the
 * storefront). Variant lines are added for every catalog product that has
 * variants, under both its current database name and its catalog name.
 */
export function buildLineIndex(catalog: Product[], rows: PriceRow[]): Map<string, LineFacts> {
  const index = new Map<string, LineFacts>()
  for (const c of catalog) index.set(norm(c.name), { price: c.price, stock: null })
  const firstByName = new Map<string, PriceRow>()
  for (const r of rows) {
    const key = norm(r.name)
    if (firstByName.has(key)) continue
    firstByName.set(key, r)
    index.set(key, { price: effective(r), stock: r.stock ?? null })
  }
  for (const c of catalog) {
    if (!c.variants?.length) continue
    const db = rows.find((r) => r.catalogId === c.id) ?? firstByName.get(norm(c.name))
    const live = db ? effective(db) : c.price
    const baseStock = db ? db.stock ?? null : null
    const names = [...new Set([db?.name, c.name].filter((n): n is string => !!n))]
    for (const v of c.variants) {
      const facts: LineFacts = isBaseVariant(c, v) ? { price: live, stock: baseStock } : { price: v.price, stock: null }
      for (const n of names) index.set(norm(variantLineName(n, v)), facts)
    }
  }
  return index
}

/** Check each line against the index. Prices are whole J$; under a cent of float drift is not a change. */
export function reviewLines(items: CartLine[], index: Map<string, LineFacts>): LineReview[] {
  return items.map((item) => {
    const f = index.get(norm(item.name))
    if (!f) return { name: item.name, qty: item.qty, cartPrice: item.price, available: null, issues: ['unknown'] }
    const issues: LineIssue[] = []
    if (f.stock !== null && f.stock <= 0) issues.push('sold_out')
    else if (f.stock !== null && item.qty > f.stock) issues.push('short')
    if (Math.abs(f.price - item.price) > 0.01) issues.push('price_changed')
    return { name: item.name, qty: item.qty, cartPrice: item.price, price: f.price, available: f.stock, issues }
  })
}

export const hasIssue = (lines: LineReview[], ...kinds: LineIssue[]) => lines.some((l) => l.issues.some((i) => kinds.includes(i)))

/** One plain sentence for a line's problems, for the cart and for checkout errors. */
export function lineMessage(l: LineReview, money: (n: number) => string): string | null {
  if (l.issues.includes('unknown')) return 'We don’t sell this item any more. Please remove it.'
  const parts: string[] = []
  if (l.issues.includes('sold_out')) parts.push('Sold out — remove it to check out.')
  if (l.issues.includes('short')) parts.push(`Only ${l.available} left — you have ${l.qty} in your cart.`)
  if (l.issues.includes('price_changed') && l.price != null) parts.push(`The price is now ${money(l.price)} (it was ${money(l.cartPrice)} when you added it).`)
  return parts.length ? parts.join(' ') : null
}
