'use client'

import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { fmt, type ShopProduct } from '@/lib/catalog'
import { activeFacetCount, applyFacets, EMPTY_FACETS, type FacetOptions, type FacetState } from '@/lib/shop/facets'

/** The Filter button and its panel: only filters that would split the products in view, with how many each leaves. */
export default function ShopFilters({ products, options, value, onChange }: { products: ShopProduct[]; options: FacetOptions; value: FacetState; onChange: (f: FacetState) => void }) {
  const [open, setOpen] = useState(false)
  const groups: { label: string; chips: { key: string; label: string; on: boolean; next: FacetState }[] }[] = []
  const set = (patch: Partial<FacetState>): FacetState => ({ ...value, ...patch })

  if (options.prices.length)
    groups.push({ label: 'Price', chips: options.prices.map((p) => ({ key: `p${p}`, label: `Up to ${fmt(p)}`, on: value.maxPrice === p, next: set({ maxPrice: value.maxPrice === p ? null : p }) })) })
  if (options.connectors.length)
    groups.push({ label: 'Connector', chips: options.connectors.map((c) => ({ key: c, label: c, on: value.connector === c, next: set({ connector: value.connector === c ? null : c }) })) })
  if (options.capacities.length)
    groups.push({ label: 'Capacity', chips: options.capacities.map((b) => ({ key: b.id, label: b.label, on: value.capacity === b.id, next: set({ capacity: value.capacity === b.id ? null : b.id }) })) })
  if (options.watts.length)
    groups.push({ label: 'Charging power', chips: options.watts.map((b) => ({ key: b.id, label: b.label, on: value.watts === b.id, next: set({ watts: value.watts === b.id ? null : b.id }) })) })
  const other: { key: string; label: string; on: boolean; next: FacetState }[] = []
  if (options.magsafe) other.push({ key: 'mag', label: 'Magnetic / MagSafe', on: value.magsafe, next: set({ magsafe: !value.magsafe }) })
  if (options.stock) other.push({ key: 'stock', label: 'In stock now', on: value.inStock, next: set({ inStock: !value.inStock }) })
  if (other.length) groups.push({ label: 'More', chips: other })
  if (options.brands.length)
    groups.push({ label: 'Brand', chips: options.brands.map((b) => ({ key: b, label: b, on: value.brand === b, next: set({ brand: value.brand === b ? null : b }) })) })

  if (!groups.length) return null
  const count = activeFacetCount(value)

  return (
    <>
      <button type="button" className="ke-shop-tool" aria-expanded={open} aria-controls="shop-filters" onClick={() => setOpen((o) => !o)}>
        <SlidersHorizontal size={16} aria-hidden /> Filter{count > 0 ? ` (${count})` : ''}
      </button>
      {count > 0 && (
        <button type="button" className="ke-shop-tool" onClick={() => onChange(EMPTY_FACETS)}><X size={15} aria-hidden /> Clear</button>
      )}
      {open && (
        <div id="shop-filters" data-testid="shop-filters" className="ke-filter" style={{ flexBasis: '100%', order: 9 }}>
          {groups.map((g) => (
            <fieldset key={g.label}>
              <legend>{g.label}</legend>
              <div>
                {g.chips.map((c) => {
                  // How many products this choice would leave, with the other filters kept.
                  const n = applyFacets(products, c.next).length
                  return (
                    <button key={c.key} type="button" aria-pressed={c.on} disabled={!c.on && n === 0} onClick={() => onChange(c.next)}>
                      {c.label}{!c.on && <small>{n}</small>}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </>
  )
}
