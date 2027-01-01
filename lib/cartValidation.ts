import { prisma } from '@/lib/prisma'
import { CATALOG } from '@/lib/catalog'
import { buildLineIndex, reviewLines, type CartLine, type LineReview, type PriceRow } from '@/lib/cartReview'
import { parseVariantLine } from '@/lib/shop/variants'

export type CartItemInput = CartLine

/**
 * The live price and stock of every line in a cart (see lib/cartReview.ts).
 * Lines are matched by name against the Product table (current prices,
 * including sales) merged with the static CATALOG (for anything not yet in
 * the database); variant lines ("Name (20,000mAh)") resolve through their
 * catalog product (audit KE-011).
 */
export async function reviewCart(items: CartItemInput[]): Promise<LineReview[]> {
  const names = new Set<string>()
  for (const i of items) {
    names.add(i.name.trim())
    const v = parseVariantLine(i.name)
    if (v) names.add(v.baseName)
  }
  const variantIds = CATALOG.filter((c) => c.variants?.length).map((c) => c.id)
  const rows = (await prisma.product.findMany({
    where: { OR: [{ name: { in: [...names], mode: 'insensitive' } }, { catalogId: { in: variantIds } }] },
    select: { name: true, price: true, salePrice: true, stock: true, catalogId: true, createdAt: true },
    // Oldest row first, so a name collision resolves the same way here as it
    // does for the storefront listing (lib/products.ts).
    orderBy: { createdAt: 'asc' },
  })) as PriceRow[]
  return reviewLines(items, buildLineIndex(CATALOG, rows))
}

/**
 * Confirms every line in a customer-submitted cart is a real product at its
 * real current price, before that cart becomes an order — and for the card
 * paths, before it becomes an amount charged to a card.
 *
 * The public checkout endpoints take `items[].price` straight from the
 * request body; a client that edits the request could otherwise check out at
 * any price it likes. Any line whose name isn't recognised or whose price
 * doesn't match exactly fails.
 *
 * Intentionally NOT applied to /api/admin/orders — staff creating a phone or
 * in-person order are trusted to enter the right figure themselves.
 */
export async function validateCartPrices(items: CartItemInput[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const lines = await reviewCart(items)
  const unknown = lines.find((l) => l.issues.includes('unknown'))
  if (unknown) return { ok: false, error: `"${unknown.name}" isn't a product we recognise. Please refresh your cart and try again.` }
  if (lines.some((l) => l.issues.includes('price_changed'))) {
    return { ok: false, error: 'One or more prices in your cart have changed. Please go back to your cart to see the new prices.' }
  }
  return { ok: true }
}

/**
 * Before a card is charged (WiPay, Fygaro), confirm tracked stock covers the
 * cart — the stock itself is only claimed once payment clears, and by then
 * an out-of-stock line can no longer be refused (audit KE-022).
 */
export async function checkCartStock(items: CartItemInput[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const lines = await reviewCart(items)
  const out = lines.find((l) => l.issues.includes('sold_out') || l.issues.includes('short'))
  if (!out) return { ok: true }
  return {
    ok: false,
    error: out.issues.includes('sold_out')
      ? `Sorry, "${out.name}" just sold out. Please update your cart and try again.`
      : `Sorry, only ${out.available} of "${out.name}" ${out.available === 1 ? 'is' : 'are'} left. Please update your cart and try again.`,
  }
}
