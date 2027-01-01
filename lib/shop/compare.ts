import { fmt, type Product } from '@/lib/catalog'
import { BENCHMARK_DEVICES, chargesFor, formatCharges } from '@/lib/productInfo'
import { connectorsOf, listedMah, listedWatts } from './compat'

/**
 * Practical comparison rows (audit §5.3). Every figure is either read from
 * the product's listing or calculated from it, and says which. "Cost per
 * usable Wh" needs each pack's rated cell voltage, which we haven't verified,
 * so the honest equivalent is cost per 1,000 mAh of listed capacity.
 */

export const PHONE = BENCHMARK_DEVICES[0]

export function costPer1000mAh(p: Pick<Product, 'price' | 'cap'>): number | null {
  const mah = listedMah(p)
  return mah ? p.price / (mah / 1000) : null
}

export interface CompareRow { label: string; render: (p: Product) => string; note?: string }

export const COMPARE_ROWS: CompareRow[] = [
  { label: 'Price', render: (p) => fmt(p.price) },
  { label: 'Capacity (listed)', render: (p) => p.cap ?? 'Not listed' },
  { label: `Est. ${PHONE.name} charges`, render: (p) => { const m = listedMah(p); return m ? formatCharges(chargesFor(m, PHONE.mah)) : '—' }, note: 'Battery maths only: listed capacity × 65% conversion ÷ the phone’s battery size.' },
  { label: 'Cost per 1,000 mAh', render: (p) => { const c = costPer1000mAh(p); return c ? fmt(Math.round(c)) : '—' }, note: 'Price ÷ listed capacity.' },
  { label: 'Max output (listed)', render: (p) => { const w = listedWatts(p); return w ? `${w} W` : 'Not listed' } },
  { label: 'Ports', render: (p) => p.ports ?? (connectorsOf(p).join(' · ') || 'Not listed') },
  { label: 'Recommended for', render: (p) => p.best ?? '—' },
  { label: 'Warranty', render: (p) => p.warranty ?? '14-day + manufacturer' },
]

/** A plain-language summary of a set of compared products. */
export function compareSummary(products: Product[]): string[] {
  const withMah = products.filter((p) => listedMah(p))
  if (products.length < 2) return []
  const out: string[] = []
  const cheapest = [...products].sort((a, b) => a.price - b.price)[0]
  out.push(`Lowest price: ${cheapest.name} at ${fmt(cheapest.price)}.`)
  if (withMah.length >= 2) {
    const value = [...withMah].sort((a, b) => (costPer1000mAh(a) ?? 0) - (costPer1000mAh(b) ?? 0))[0]
    const biggest = [...withMah].sort((a, b) => (listedMah(b) ?? 0) - (listedMah(a) ?? 0))[0]
    out.push(`Most capacity for the money: ${value.name} (${fmt(Math.round(costPer1000mAh(value) ?? 0))} per 1,000 mAh).`)
    if (biggest.id !== value.id) out.push(`Most capacity overall: ${biggest.name} (${biggest.cap}) — about ${formatCharges(chargesFor(listedMah(biggest)!, PHONE.mah))} ${PHONE.name} charges.`)
  }
  const wireless = products.filter((p) => connectorsOf(p).includes('MagSafe'))
  if (wireless.length && wireless.length < products.length) out.push(`Want to charge without a cable? ${wireless.map((p) => p.name).join(' or ')} ${wireless.length > 1 ? 'snap' : 'snaps'} onto MagSafe iPhones (12 onwards).`)
  return out
}
