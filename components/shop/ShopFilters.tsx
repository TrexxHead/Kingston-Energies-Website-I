'use client'

import { SlidersHorizontal, X } from 'lucide-react'
import { fmt } from '@/lib/catalog'
import { activeFacetCount, EMPTY_FACETS, type FacetOptions, type FacetState } from '@/lib/shop/facets'

/** Filter chips for the products in view — only the filters that would split them. */
export default function ShopFilters({ options, value, onChange }: { options: FacetOptions; value: FacetState; onChange: (f: FacetState) => void }) {
  const groups: { label: string; chips: { key: string; label: string; on: boolean; toggle: () => void }[] }[] = []
  const set = (patch: Partial<FacetState>) => onChange({ ...value, ...patch })

  if (options.prices.length)
    groups.push({ label: 'Price', chips: options.prices.map((p) => ({ key: `p${p}`, label: `Up to ${fmt(p)}`, on: value.maxPrice === p, toggle: () => set({ maxPrice: value.maxPrice === p ? null : p }) })) })
  if (options.connectors.length)
    groups.push({ label: 'Connector', chips: options.connectors.map((c) => ({ key: c, label: c, on: value.connector === c, toggle: () => set({ connector: value.connector === c ? null : c }) })) })
  if (options.capacities.length)
    groups.push({ label: 'Capacity', chips: options.capacities.map((b) => ({ key: b.id, label: b.label, on: value.capacity === b.id, toggle: () => set({ capacity: value.capacity === b.id ? null : b.id }) })) })
  if (options.watts.length)
    groups.push({ label: 'Wattage', chips: options.watts.map((b) => ({ key: b.id, label: b.label, on: value.watts === b.id, toggle: () => set({ watts: value.watts === b.id ? null : b.id }) })) })
  const other: { key: string; label: string; on: boolean; toggle: () => void }[] = []
  if (options.magsafe) other.push({ key: 'mag', label: 'Magnetic / MagSafe', on: value.magsafe, toggle: () => set({ magsafe: !value.magsafe }) })
  if (options.stock) other.push({ key: 'stock', label: 'In stock now', on: value.inStock, toggle: () => set({ inStock: !value.inStock }) })
  if (other.length) groups.push({ label: 'Other', chips: other })
  if (options.brands.length)
    groups.push({ label: 'Brand', chips: options.brands.map((b) => ({ key: b, label: b, on: value.brand === b, toggle: () => set({ brand: value.brand === b ? null : b }) })) })

  if (!groups.length) return null
  const count = activeFacetCount(value)

  return (
    <div data-testid="shop-filters" role="group" aria-label="Filter products" style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 18px' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.18em', color: 'var(--color-text-muted)' }}>
        <SlidersHorizontal size={13} aria-hidden /> FILTER
      </span>
      {groups.map((g) => (
        <div key={g.label} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{g.label}:</span>
          {g.chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.on}
              onClick={c.toggle}
              style={{
                padding: '6px 12px', borderRadius: 999, cursor: 'pointer', fontSize: 12.5, fontFamily: 'var(--font-body)',
                border: `1.5px solid ${c.on ? 'var(--ke-green-600)' : 'var(--color-border)'}`,
                background: c.on ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                color: c.on ? 'var(--color-primary-strong)' : 'var(--color-text)', fontWeight: c.on ? 600 : 400,
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      ))}
      {count > 0 && (
        <button type="button" onClick={() => onChange(EMPTY_FACETS)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', fontSize: 12.5, color: 'var(--color-text-muted)', textDecoration: 'underline' }}>
          <X size={13} aria-hidden /> Clear {count} filter{count > 1 ? 's' : ''}
        </button>
      )}
    </div>
  )
}
