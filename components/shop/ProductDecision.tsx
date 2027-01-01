import Link from 'next/link'
import { fmt, type ShopProduct } from '@/lib/catalog'
import { deliveryBusinessDays, estimatedArrival, FREE_DELIVERY_THRESHOLD, viaKnutsford } from '@/lib/delivery'
import { type PowerFit, type SpecRow } from '@/lib/catalogue/specSheet'
import { COMPARE_ROWS, compareSummary } from '@/lib/shop/compare'
import { connectorsOf, deviceEnds } from '@/lib/shop/compat'

/**
 * The product page as a purchasing decision tool (audit §5.2): what it fits,
 * when it arrives, what it is (verified), what it can run, how it compares,
 * and what happens if something goes wrong. Server-rendered, no guesses.
 */

const wrap: React.CSSProperties = { maxWidth: 1240, margin: '0 auto', padding: '36px var(--ke-gutter) 8px' }
const h2: React.CSSProperties = { fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, letterSpacing: '-.02em', margin: '0 0 6px' }
const muted: React.CSSProperties = { fontSize: 13.5, color: 'var(--color-text-muted)', margin: '0 0 16px', lineHeight: 1.55 }
const box: React.CSSProperties = { border: '1px solid var(--color-border)', borderRadius: 16, padding: '16px 18px', background: 'var(--color-surface)' }

export const SECTIONS = [
  ['compatibility', 'Fits'],
  ['delivery', 'Delivery'],
  ['specs', 'Specifications'],
  ['powers', 'What it powers'],
  ['compare', 'Compare'],
  ['warranty', 'Warranty'],
  ['reviews', 'Reviews'],
  ['faq', 'FAQ'],
] as const

export function SectionNav({ hasPowers }: { hasPowers: boolean }) {
  return (
    <nav aria-label="On this page" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 22 }}>
      {SECTIONS.filter(([id]) => hasPowers || id !== 'powers').map(([id, label]) => (
        <a key={id} href={`#${id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 36, fontSize: 14, padding: '0 14px', borderRadius: 999, border: '1px solid var(--color-border)', color: 'var(--color-text)', textDecoration: 'none' }}>
          {label}
        </a>
      ))}
    </nav>
  )
}

const DEVICE_GUIDE: Record<string, string> = {
  'USB-C': 'iPhone 15 and newer, current Android phones (Samsung, Pixel, Motorola…), recent iPads and most laptops that charge over USB-C.',
  Lightning: 'iPhone 5 to iPhone 14, and older iPads and AirPods cases.',
  MagSafe: 'iPhone 12 and newer (snaps on magnetically; a MagSafe case keeps it aligned).',
  'USB-A': 'Any older cable with the rectangular USB plug.',
  'Micro-USB': 'Older Android phones, speakers and accessories.',
  'AC outlet': 'Household appliances with a standard plug — within the output limits listed below.',
}

export function Compatibility({ product }: { product: ShopProduct }) {
  const ends = deviceEnds(product)
  const all = connectorsOf(product)
  return (
    <section id="compatibility" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>Will it work with what I have?</h2>
      {ends.length ? (
        <>
          <p style={muted}>From the connectors named in this product’s listing{all.length > ends.length ? ` (it plugs in with ${all.filter((c) => !ends.includes(c)).join(' / ')})` : ''}.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12 }}>
            {ends.map((c) => (
              <div key={c} style={box}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>{c}</div>
                <div style={{ fontSize: 13.5, color: 'var(--color-text-muted)', marginTop: 4, lineHeight: 1.5 }}>{DEVICE_GUIDE[c]}</div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p style={muted}>This listing doesn’t name its connectors. <Link href="/contact" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>Ask us</Link> and we’ll confirm before you buy.</p>
      )}
    </section>
  )
}

export function Delivery({ price }: { price: number }) {
  const kingston = estimatedArrival('standard', 'Kingston')
  const islandwide = estimatedArrival('standard', 'St. Ann')
  const free = price >= FREE_DELIVERY_THRESHOLD
  return (
    <section id="delivery" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>When will it arrive?</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
        <div style={box}><strong>Kingston &amp; St. Andrew</strong><div style={{ fontSize: 13.5, marginTop: 4 }}>Our courier · usually {kingston}</div></div>
        <div style={box}><strong>Other parishes</strong><div style={{ fontSize: 13.5, marginTop: 4 }}>{viaKnutsford('St. Ann') ? 'Knutsford Express' : 'Courier'} · usually {islandwide}</div></div>
        <div style={box}><strong>Free pickup</strong><div style={{ fontSize: 13.5, marginTop: 4 }}>Halfway Tree or New Kingston — we message you when it’s ready.</div></div>
      </div>
      <p style={{ ...muted, marginTop: 10 }}>
        {free ? 'Standard delivery is free on this item.' : `Standard delivery is free when your items come to ${fmt(FREE_DELIVERY_THRESHOLD)} or more.`} Exact fees and dates for your parish are shown at checkout before you pay. Dates are business days and assume the item is in stock.
      </p>
    </section>
  )
}

export function Specifications({ rows, productName, manualUrl }: { rows: SpecRow[]; productName: string; manualUrl?: string }) {
  if (!rows.length) return null
  const known = rows.filter((r) => r.value)
  const open = rows.filter((r) => !r.value).map((r) => /^[A-Z][a-z]/.test(r.label) ? r.label.charAt(0).toLowerCase() + r.label.slice(1) : r.label)
  return (
    <section id="specs" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>{known.length ? 'Confirmed specifications' : 'Specifications'}</h2>
      {known.length > 0 && (
        <>
          <p style={muted}>Checked against the maker’s documents or the label.</p>
          <table data-testid="spec-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
            <caption style={{ position: 'absolute', left: -9999 }}>{productName} specifications</caption>
            <tbody>
              {known.map((r) => (
                <tr key={r.key} style={{ borderTop: '1px solid var(--color-border)' }}>
                  <th scope="row" style={{ textAlign: 'left', fontWeight: 500, padding: '11px 12px 11px 0', color: 'var(--color-text-muted)', width: '45%' }}>{r.label}</th>
                  <td style={{ padding: '11px 0', fontWeight: 600 }}>{r.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {open.length > 0 && (
        <p data-testid="spec-open" style={{ ...muted, margin: '14px 0 24px', maxWidth: '68ch' }}>
          {known.length ? 'Not confirmed with the maker yet' : 'We are still confirming this product’s figures with the maker'}: {open.join(', ')}. Need one before you buy?{' '}
          <Link href="/contact" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>Ask us</Link>.
        </p>
      )}
      {manualUrl && (
        <p style={{ ...muted, margin: '14px 0 0' }}>
          <a href={manualUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline', fontWeight: 600 }}>Open the manufacturer’s user guide (PDF)</a> for setup, charging and safety.
        </p>
      )}
    </section>
  )
}

export function WhatItPowers({ fit, calcHref, productName }: { fit: PowerFit[]; calcHref: string; productName: string }) {
  const tone = { yes: { c: '#2f7a1f', t: 'Yes' }, no: { c: '#b3261e', t: 'No' }, check: { c: '#9a6700', t: 'Check' } }
  return (
    <section id="powers" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>What it can and can’t power</h2>
      <a
        href={calcHref}
        data-testid="calc-backup"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, margin: '6px 0 14px', padding: '12px 18px', borderRadius: 999, background: 'var(--ke-dark-bg)', color: 'var(--ke-dark-text)', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14.5, textDecoration: 'none' }}
      >
        Calculate how long this will power my home →
      </a>
      {fit.length ? (
        <>
          <p style={muted}>Common appliances at their <em>typical</em> running power (from our reference table) against the {productName}’s verified continuous output. Your own appliance labels are what count — the calculator uses them.</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 10 }}>
            {fit.map((f) => (
              <li key={f.name} style={{ ...box, padding: '12px 14px' }}>
                <span style={{ fontWeight: 700, color: tone[f.verdict].c }}>{tone[f.verdict].t}</span> · <strong>{f.name}</strong>
                <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 4, lineHeight: 1.45 }}>{f.why}</div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p style={muted}>We list what it can run once its continuous output is verified. Until then, the calculator lets you enter the figures from the label.</p>
      )}
    </section>
  )
}

export function CompareAlternatives({ product, alternatives }: { product: ShopProduct; alternatives: ShopProduct[] }) {
  const set = [product, ...alternatives].slice(0, 4)
  if (set.length < 2) return null
  const rows = COMPARE_ROWS.filter((r) => set.some((p) => !['—', 'Not listed'].includes(r.render(p))))
  return (
    <section id="compare" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>How it compares</h2>
      <div style={{ overflowX: 'auto' }}>
        <table data-testid="compare-alternatives" style={{ borderCollapse: 'collapse', width: '100%', minWidth: 560, fontSize: 13.5 }}>
          <thead>
            <tr>
              <th aria-hidden style={{ width: 170 }} />
              {set.map((p) => (
                <th key={p.id} scope="col" style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '2px solid var(--color-border)' }}>
                  {p.id === product.id ? <span>{p.name} <span style={{ fontSize: 11, color: 'var(--color-primary-strong)' }}>(this one)</span></span> : <Link href={`/product/${p.id}`} style={{ color: 'var(--color-text)' }}>{p.name}</Link>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" title={r.note} style={{ textAlign: 'left', fontWeight: 500, color: 'var(--color-text-muted)', padding: '9px 12px 9px 0', borderBottom: '1px solid var(--color-border)' }}>{r.label}{r.note ? ' *' : ''}</th>
                {set.map((p) => <td key={p.id} style={{ padding: '9px 12px', borderBottom: '1px solid var(--color-border)', fontWeight: p.id === product.id ? 700 : 500 }}>{r.render(p)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul style={{ margin: '12px 0 0', paddingLeft: 18, fontSize: 14, lineHeight: 1.55 }}>
        {compareSummary(set).map((l) => <li key={l}>{l}</li>)}
      </ul>
      {rows.some((r) => r.note) && <p style={{ ...muted, marginTop: 8, fontSize: 12.5 }}>* {rows.filter((r) => r.note).map((r) => r.note).join(' ')}</p>}
    </section>
  )
}

export function WarrantyReturns({ warranty }: { warranty?: string }) {
  return (
    <section id="warranty" style={{ ...wrap, scrollMarginTop: 90 }}>
      <h2 style={h2}>Warranty and returns</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12 }}>
        <div style={box}><strong>Arrives faulty?</strong><div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>Replacement or full refund within 14 days of delivery, at no cost to you.</div></div>
        <div style={box}><strong>Changed your mind?</strong><div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>Return unused items in their original packaging within 14 days for a refund or exchange.</div></div>
        <div style={box}><strong>After that</strong><div style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>{warranty && warranty !== '14-day + manufacturer' ? warranty : 'The manufacturer’s own warranty applies; the length varies by brand.'}</div></div>
      </div>
      <p style={{ ...muted, marginTop: 10 }}>
        Full terms: <Link href="/legal/warranty" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>warranty</Link> · <Link href="/legal/returns" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>returns</Link>
      </p>
    </section>
  )
}

export function ProductFaq({ product }: { product: ShopProduct }) {
  const items: [string, React.ReactNode][] = []
  if (product.cat === 'powerbanks') {
    items.push(['Can I take it on a plane?', 'Power banks go in carry-on luggage, not checked bags. Most airlines allow packs under 100 Wh without approval — check your airline before you fly.'])
    items.push(['How many times will it charge my phone?', <>It depends on your phone’s battery. The estimates above use real phone battery sizes and allow for about a third being lost to heat and voltage conversion.</>])
  }
  if (product.cat === 'stations') {
    if (!connectorsOf(product).includes('AC outlet')) items.push(['Will it run my fridge, fan or router?', 'No. It has no wall outlet: it charges things that plug in by USB, such as phones, tablets and laptops.'])
    else items.push(['Will it run my fridge?', <>That depends on your fridge’s running and starting power and how long the outage lasts. <Link href="#powers" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>Use the calculator above</Link> with the figures from your fridge’s label.</>])
    items.push(['Can I charge it with solar?', 'Only within its solar input limits (listed in the specifications once verified). Ask us before pairing a panel you already own.'])
  }
  if (product.cat === 'chargers' || product.cat === 'components') {
    items.push(['Will it fast-charge my phone?', 'Fast charging needs a charger, cable and phone that all support the same standard (USB Power Delivery for iPhone and most Android phones).'])
  }
  const [k1, k2] = deliveryBusinessDays('standard', 'Kingston')
  const [o1, o2] = deliveryBusinessDays('standard', 'St. Ann')
  items.push(['When will I get it?', `Kingston and St. Andrew: usually ${k1}–${k2} business days by our courier. Most other parishes: ${o1}–${o2} business days via Knutsford Express, collected at the branch you choose. Your date is shown at checkout.`])
  items.push(['Do you sell to businesses?', <>Yes — quantity discounts apply per item. <Link href="/bulk-corporate" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>Ask for a bulk quote</Link>.</>])
  return (
    <section id="faq" style={{ ...wrap, padding: '24px var(--ke-gutter) 64px', scrollMarginTop: 90 }}>
      <h2 style={h2}>Questions about the {product.name}</h2>
      <div style={{ display: 'grid', gap: 8 }}>
        {items.map(([q, a]) => (
          <details key={q} style={{ ...box, padding: '12px 16px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{q}</summary>
            <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: 8, color: 'var(--color-text)' }}>{a}</div>
          </details>
        ))}
      </div>
    </section>
  )
}
