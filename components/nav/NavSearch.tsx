'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import type { ShopProduct } from '@/lib/catalog'
import { fmt } from '@/lib/catalog'
import { fuzzyScore } from '@/lib/search'
import { analytics } from '@/lib/analytics'
import ProductImage from '@/components/shop/ProductImage'
import { TOOL_GROUPS, SOLUTION_GROUPS, LEARN_GROUPS } from './energyNav'

type Item = Pick<ShopProduct, 'id' | 'name' | 'spec' | 'brand' | 'tags' | 'image' | 'cat' | 'price' | 'inStock'>
type Hit = { key: string; href: string; title: string; sub: string; icon: React.ReactNode }

const PAGES = [...TOOL_GROUPS, ...SOLUTION_GROUPS, ...LEARN_GROUPS].flatMap((g) => g.links).filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i)

/**
 * Site search in the navbar: the magnifier unrolls into a field in place, and
 * finds products, tools and guides together. Enter with nothing picked runs
 * the shop search, which understands needs like "charger under J$3,000".
 */
export default function NavSearch() {
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(-1)
  const [products, setProducts] = useState<Item[] | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    setOpen(false)
    setQ('')
  }, [pathname])

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const down = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open])

  // Fetched once, the first time someone opens it. Pages still work if this fails.
  const wanted = useRef(false)
  function expand() {
    setOpen(true)
    if (wanted.current) return
    wanted.current = true
    fetch('/api/products?items=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items)) setProducts(d.items)
      })
      .catch(() => {})
  }

  const term = q.trim()
  const hits = useMemo<Hit[]>(() => {
    if (!term) return []
    const rank = <T,>(xs: T[], fields: (x: T) => string[], n: number) =>
      xs.map((x) => ({ x, s: Math.max(0, ...fields(x).map((f) => fuzzyScore(term, f))) })).filter((m) => m.s >= 40).sort((a, b) => b.s - a.s).slice(0, n).map((m) => m.x)
    return [
      ...rank(products ?? [], (p) => [p.name, p.spec, p.brand ?? '', ...(p.tags ?? [])], 4).map((p) => ({
        key: p.id, href: `/product/${p.id}`, title: p.name, sub: `${fmt(p.price)}${p.inStock ? '' : ' · sold out'}`,
        icon: <ProductImage src={p.image} alt="" cat={p.cat} sizes="38px" iconSize={16} />,
      })),
      ...rank(PAGES, (l) => [l.label, l.blurb], 4).map((l) => ({ key: l.href, href: l.href, title: l.label, sub: l.blurb, icon: <l.Icon size={17} /> })),
    ]
  }, [term, products])

  const go = (href: string) => {
    setOpen(false)
    if (term) analytics.trackSearch(term)
    router.push(href)
  }
  const shop = () => (term ? go(`/shop?q=${encodeURIComponent(term)}`) : input.current?.focus())
  const rows = term ? [...hits, { key: 'all', href: `/shop?q=${encodeURIComponent(term)}`, title: `Search the shop for “${term}”`, sub: 'By name, need or budget', icon: <Search size={17} /> }] : []

  return (
    <div ref={wrap} className="ke-ns" data-open={open || undefined} data-typing={(open && !!q) || undefined} role="search">
      <div className="ke-ns-box">
        <button ref={btn} type="button" className="ke-ns-go" aria-label={open ? 'Search' : 'Open search'} aria-expanded={open} onClick={() => (open ? shop() : expand())}>
          <Search size={17} aria-hidden />
        </button>
        <input
          ref={input}
          value={q}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open || undefined}
          role="combobox"
          aria-label="Search products, tools and guides"
          aria-expanded={rows.length > 0 && open}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="Try “charger under J$3,000”"
          onChange={(e) => {
            setQ(e.target.value)
            setActive(-1)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false)
              btn.current?.focus()
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => (rows.length ? (a + (e.key === 'ArrowDown' ? 1 : -1) + rows.length + (a < 0 && e.key === 'ArrowUp' ? 1 : 0)) % rows.length : -1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (rows[active]) go(rows[active].href)
              else shop()
            }
          }}
        />
        {open && (
          <button type="button" className="ke-ns-go" aria-label="Close search" onClick={() => { setOpen(false); btn.current?.focus() }}>
            <X size={16} aria-hidden />
          </button>
        )}
      </div>
      {open && rows.length > 0 && (
        <ul id={listId} className="ke-ns-list" role="listbox" aria-label="Suggestions">
          {rows.map((h, i) => (
            <li key={h.key} id={`${listId}-${i}`} role="option" aria-selected={i === active} onPointerEnter={() => setActive(i)} onClick={() => go(h.href)}>
              <span className="ke-ns-ic" aria-hidden>{h.icon}</span>
              <span>{h.title}<small>{h.sub}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
