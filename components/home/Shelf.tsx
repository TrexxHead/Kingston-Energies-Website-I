'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CATEGORY_PILLS, type Category, type ShopProduct } from '@/lib/catalog'
import Glide from '@/components/motion/Glide'
import ProductCard from '@/components/shop/ProductCard'

/** What is in the shop right now, by kind, with prices and Add to cart. */
export default function Shelf({ products }: { products: ShopProduct[] }) {
  const tabs = CATEGORY_PILLS.filter((c) => c.id !== 'all' && products.some((p) => p.cat === c.id)) as { id: Category; label: string }[]
  const [cat, setCat] = useState<Category>(tabs[0]?.id ?? 'powerbanks')
  const all = products.filter((p) => p.cat === cat).sort((a, b) => Number(b.inStock) - Number(a.inStock) || Number(!!b.image) - Number(!!a.image))
  if (!tabs.length) return null
  return (
    <section className="kh-sec" aria-labelledby="shelf-title">
      <div className="kh-wrap">
        <div className="kh-head">
          <h2 id="shelf-title">On the shelf</h2>
          <div role="group" aria-label="Kind of product" className="kh-tabs">
            <Glide bg="var(--color-text)" />
            {tabs.map((t) => (
              <button key={t.id} type="button" aria-pressed={t.id === cat} onClick={() => setCat(t.id)}>{t.label}</button>
            ))}
          </div>
        </div>
        <div className="kh-shelf" key={cat}>
          {all.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
        <Link href={`/shop?category=${cat}`} className="kh-more">
          {all.length > 4 ? `See all ${all.length}` : 'Open in the shop'}
        </Link>
      </div>
    </section>
  )
}
