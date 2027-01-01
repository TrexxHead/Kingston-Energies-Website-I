import { NextResponse } from 'next/server'
import { getShopProducts } from '@/lib/products'

/**
 * Public, lightweight live price/stock map keyed by catalog id, so client
 * components (e.g. the compare modal) can show the same up-to-date figures as
 * the shop instead of the static catalog fallback.
 */
export async function GET(req: Request) {
  const products = await getShopProducts()
  const prices = Object.fromEntries(products.map((p) => [p.id, { price: p.price, inStock: p.inStock, stock: p.stock }]))
  // ?items=1 adds the short product list the navbar search looks through.
  if (new URL(req.url).searchParams.get('items') !== '1') return NextResponse.json({ prices })
  const items = products.map((p) => ({ id: p.id, name: p.name, spec: p.spec, brand: p.brand, tags: p.tags, image: p.image, cat: p.cat, price: p.price, inStock: p.inStock }))
  return NextResponse.json({ prices, items })
}
