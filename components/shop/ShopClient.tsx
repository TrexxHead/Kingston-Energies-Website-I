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
import { applyFacets, EMPTY_FACETS, facetOptions, type FacetState } from '@/lib/shop/facets'
import { applyIntent, intentReason, isIntent, parseShopQuery } from '@/lib/shop/intent'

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
  const visible = applyFacets(searched, facets)
  const countLabel = String(visible.length).padStart(2, '0') + ' ITEMS'

  return (
    <CommerceShell>
      <section style={{ maxWidth: 1240, margin: '0 auto', padding: '56px 32px 96px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--color-primary)' }}>
              THE&nbsp;CATALOG:&nbsp;{countLabel}
            </div>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'clamp(38px,6vw,56px)',
                letterSpacing: '-.025em',
                lineHeight: 1,
                color: 'var(--color-text)',
                margin: '16px 0 0',
              }}
            >
              Shop Kingston.
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {CATEGORY_PILLS.map((pill) => {
              const selected = cats.includes(pill.id)
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => { setCats([pill.id]); setFacets(EMPTY_FACETS); if (needSearch) setQuery('') }}
                  style={{
                    padding: '9px 16px',
                    borderRadius: 999,
                    cursor: 'pointer',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 600,
                    fontSize: 12.5,
                    whiteSpace: 'nowrap',
                    border: `1.5px solid ${selected ? 'var(--ke-dark-bg)' : 'var(--color-border)'}`,
                    background: selected ? 'var(--ke-dark-bg)' : 'var(--color-surface)',
                    color: selected ? 'var(--ke-dark-text)' : 'var(--color-text)',
                  }}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ marginTop: 24 }}>
          <SmartSearch products={products} query={query} onQuery={setQuery} />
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

        <ShopFilters options={options} value={facets} onChange={setFacets} />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: 'none',
              border: '1px solid var(--color-border)',
              borderRadius: 999,
              padding: '9px 16px',
              cursor: 'pointer',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              letterSpacing: '.2em',
              color: 'var(--color-text-muted)',
            }}
          >
            <Scale size={14} />
            COMPARE&nbsp;POWER&nbsp;BANKS
          </button>
        </div>

        {visible.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px 20px', marginTop: 20 }}>
            <p style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18, margin: 0 }}>
              {needSearch ? 'Nothing we sell matches all of that yet.' : q ? `No products match "${q}".` : 'Nothing in this category yet.'}
            </p>
            <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: '8px 0 20px' }}>
              {needSearch ? 'Try loosening the price or filters, or tell us what you need and we’ll find it for you.' : q ? 'Try a different search term or browse a category instead.' : 'Try a different category, or see everything we carry.'}
            </p>
            <button
              type="button"
              onClick={() => { setCats(['all']); setQuery(''); setFacets(EMPTY_FACETS) }}
              style={{
                border: '1.5px solid var(--ke-dark-bg)', background: 'var(--ke-dark-bg)', color: 'var(--ke-dark-text)',
                borderRadius: 999, padding: '10px 20px', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, cursor: 'pointer',
              }}
            >
              Show all products
            </button>
          </div>
        ) : (
          <div className="kp-3col" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 20, marginTop: 20 }}>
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
