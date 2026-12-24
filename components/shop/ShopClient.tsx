'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Scale } from 'lucide-react'
import CommerceShell from '@/components/shop/CommerceShell'
import ProductCard from '@/components/shop/ProductCard'
import CompareModal from '@/components/shop/CompareModal'
import SmartSearch from '@/components/shop/SmartSearch'
import { CATEGORY_PILLS, type Category, type ShopProduct } from '@/lib/catalog'
import { fuzzyScore } from '@/lib/search'
import ShopFilters from '@/components/shop/ShopFilters'
import { activeFacetCount, applyFacets, EMPTY_FACETS, facetOptions, type FacetState } from '@/lib/shop/facets'
import { applyIntent, intentReason, isIntent, needsOutlet, parseShopQuery } from '@/lib/shop/intent'
import '@/app/shop/shop.css'
import Glide from '@/components/motion/Glide'

export default function ShopClient({ products }: { products: ShopProduct[] }) {
  const searchParams = useSearchParams()
  // Usually a single category, but a deep link can name more than one (e.g.
  // the homepage's "Chargers & cables" card links to chargers,components —
  // two separate catalog categories shown together there) via a comma-
  // separated list.
  const initialCats = (searchParams.get('category')?.split(',').filter(Boolean) as ('all' | Category)[] | undefined) ?? []
  const [cats, setCats] = useState<('all' | Category)[]>(initialCats.length ? initialCats : ['all'])
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  const [compareOpen, setCompareOpen] = useState(false)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch('/api/favorites')
      .then((r) => (r.ok ? r.json() : { productIds: [] }))
      .then((d: { productIds: string[] }) => setSavedIds(new Set(d.productIds ?? [])))
      .catch(() => {})
  }, [])

  const [facets, setFacets] = useState<FacetState>(EMPTY_FACETS)
  const byCat = products.filter((p) => cats.includes('all') || cats.includes(p.cat))
  const q = query.trim()
  // A plain-language need ("charger for iPhone 15", "under J$6,000") becomes
  // filters, searched across every category; a product name stays a name search.
  const intent = useMemo(() => (q ? parseShopQuery(q) : null), [q])
  const needSearch = !!intent && isIntent(intent)
  const searched = needSearch
    ? applyIntent(products, intent)
    : q
    ? byCat
        .map((p) => ({ p, s: Math.max(fuzzyScore(q, p.name), fuzzyScore(q, p.spec), fuzzyScore(q, p.brand ?? ''), ...(p.tags ?? []).map((t) => fuzzyScore(q, t))) }))
        .filter((m) => m.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((m) => m.p)
    : byCat
  const options = useMemo(() => facetOptions(searched), [searched])
  // In stock first, then products with a real photo; otherwise the catalogue's (or the search's) order.
  const visible = applyFacets(searched, facets)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (q ? 0 : Number(b.p.inStock) - Number(a.p.inStock) || Number(!!b.p.image) - Number(!!a.p.image)) || a.i - b.i)
    .map((x) => x.p)

  return (
    <CommerceShell>
      <section className="ke-shop">
        <h1>Shop</h1>
        <SmartSearch products={products} query={query} onQuery={setQuery} />
        <div role="group" aria-label="Category" className="ke-shop-cats">
          <Glide bg="var(--color-text)" />
          {CATEGORY_PILLS.map((pill) => (
            <button key={pill.id} type="button" aria-pressed={cats.includes(pill.id)} onClick={() => { setCats([pill.id]); setFacets(EMPTY_FACETS); if (needSearch) setQuery('') }}>
              {pill.label}
            </button>
          ))}
        </div>

        {needSearch && intent && (
          <div data-testid="search-understood" style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <span style={{ color: 'var(--color-text-muted)' }}>Showing products for:</span>
            {intent.understood.map((u) => (
              <span key={u} style={{ padding: '4px 10px', borderRadius: 999, background: 'var(--color-primary-soft)', color: 'var(--color-primary-strong)', fontWeight: 600, fontSize: 12.5 }}>{u}</span>
            ))}
            {intent.device && <span style={{ color: 'var(--color-text-muted)', fontSize: 12.5 }}>{intent.device.note}</span>}
            {intent.need === 'backup' && (
              <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                How long a battery lasts depends on what you plug in —{' '}
                <Link href="/storm-ready#backup-runtime" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>work it out with the backup calculator</Link>{' '}or{' '}
                <Link href="/find-my-power" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>answer a few questions</Link>.
              </span>
            )}
          </div>
        )}

        <div className="ke-shop-bar">
          <p role="status">{visible.length} product{visible.length === 1 ? '' : 's'}</p>
          <ShopFilters products={searched} options={options} value={facets} onChange={setFacets} />
          <button type="button" className="ke-shop-tool" onClick={() => setCompareOpen(true)}>
            <Scale size={16} aria-hidden /> Compare<span className="ke-wide">power banks</span>
          </button>
        </div>

        {visible.length === 0 ? (
          <div className="ke-shop-none">
            <p>
              {activeFacetCount(facets) > 0 && searched.length > 0
                ? 'Nothing here matches those filters together.'
                : needSearch && intent && needsOutlet(intent) ? `We don’t stock anything that runs a ${intent.appliance} yet: it needs a battery with a wall outlet, and ours charge over USB.` : needSearch ? 'Nothing we sell matches all of that yet. Loosen the price, or tell us what you need.' : q ? `No products match “${q}”.` : 'Nothing in this category yet.'}
            </p>
            <div>
              {activeFacetCount(facets) > 0 && <button type="button" className="ke-shop-tool" onClick={() => setFacets(EMPTY_FACETS)}>Clear the filters</button>}
              <button type="button" className="ke-shop-tool" onClick={() => { setCats(['all']); setQuery(''); setFacets(EMPTY_FACETS) }}>Show all products</button>
              <Link href="/contact" className="ke-shop-tool">Ask us</Link>
            </div>
          </div>
        ) : (
          <div className="ke-shop-grid">
            {visible.map((p) => {
              const why = needSearch && intent ? intentReason(p, intent) : null
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <ProductCard product={p} initialSaved={savedIds.has(p.id)} onCompare={() => setCompareOpen(true)} />
                  {why && <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-primary-strong)' }}>✓ {why}</p>}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {compareOpen && <CompareModal onClose={() => setCompareOpen(false)} />}
    </CommerceShell>
  )
}
