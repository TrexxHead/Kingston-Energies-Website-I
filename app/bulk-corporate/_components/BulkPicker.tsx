'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Minus, Plus } from 'lucide-react'
import { fmt } from '@/lib/catalog'
import { MAX_QUOTE_QTY, quoteHref } from '@/lib/shop/quoteLink'

export interface BulkItem { id: string; name: string; price: number; img: string | null }

/** Tap quantities here and the quote form opens with them already filled in. */
export default function BulkPicker({ items }: { items: BulkItem[] }) {
  const [qty, setQty] = useState<Record<string, number>>({})
  const set = (id: string, n: number) => setQty((q) => ({ ...q, [id]: Math.min(MAX_QUOTE_QTY, Math.max(0, Math.round(n) || 0)) }))
  const units = Object.values(qty).reduce((s, n) => s + n, 0)
  const total = items.reduce((s, i) => s + i.price * (qty[i.id] ?? 0), 0)

  return (
    <div className="ke-bk">
      <style>{CSS}</style>
      <ul>
        {items.map((i) => {
          const n = qty[i.id] ?? 0
          return (
            <li key={i.id} data-on={n > 0}>
              <div className="ke-bk-pic">{i.img && <Image src={i.img} alt="" fill sizes="96px" />}</div>
              <div className="ke-bk-t"><strong>{i.name}</strong><small>{fmt(i.price)} each</small></div>
              <div className="ke-bk-q">
                <button type="button" aria-label={`Fewer ${i.name}`} disabled={!n} onClick={() => set(i.id, n - 5)}><Minus size={16} /></button>
                <input aria-label={`How many ${i.name}`} inputMode="numeric" value={n || ''} placeholder="0" onChange={(e) => set(i.id, Number(e.target.value.replace(/\D/g, '')))} />
                <button type="button" aria-label={`5 more ${i.name}`} onClick={() => set(i.id, n + 5)}><Plus size={16} /></button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="ke-bk-sum" aria-live="polite">
        <div>
          <strong>{units ? `${units} item${units === 1 ? '' : 's'}, ${fmt(total)} at shop prices` : 'Nothing added yet'}</strong>
          <span>{units ? 'We reply with a bulk price and check stock before you pay anything.' : 'Add products, or go straight to the form and describe it.'}</span>
        </div>
        <Link href={quoteHref(qty)} data-testid="bulk-quote">{units ? 'Ask for a bulk price' : 'Describe my order'}</Link>
      </div>
    </div>
  )
}

const CSS = `
.ke-bk ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:0 40px}
.ke-bk li{display:grid;grid-template-columns:64px 1fr auto;gap:14px;align-items:center;padding:12px 0;border-top:1px solid rgb(var(--ke-fg-rgb) / .12)}
.ke-bk-pic{position:relative;width:64px;height:64px;border-radius:14px;overflow:hidden;background:rgb(var(--ke-fg-rgb) / .06)}
.ke-bk-pic img{object-fit:cover}
.ke-bk-t strong{display:block;font-size:15.5px;line-height:1.3;color:var(--ke-ink-strong)}
.ke-bk-t small{font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-bk-q{display:flex;align-items:center;border:1.5px solid rgb(var(--ke-fg-rgb) / .2);border-radius:999px}
.ke-bk li[data-on=true] .ke-bk-q{border-color:var(--ke-green-400)}
.ke-bk-q button{display:grid;place-items:center;width:40px;height:44px;border:0;background:none;color:var(--ke-ink-strong);cursor:pointer}
.ke-bk-q button:disabled{opacity:.35}
.ke-bk-q input{width:36px;height:40px;border:0;background:none;text-align:center;font:inherit;font-weight:700;font-size:16px;color:var(--ke-ink-strong)}
.ke-bk-q input::placeholder{color:var(--ke-dark-text-muted)}
.ke-bk-sum{position:sticky;bottom:calc(var(--ke-bb-h,0px) + 10px);z-index:20;display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:18px;padding:14px 14px 14px 20px;border-radius:20px;background:var(--ke-dark-card);border:1px solid rgb(var(--ke-fg-rgb) / .16);box-shadow:0 10px 30px rgb(0 0 0 / .18)}
.ke-bk-sum strong{display:block;color:var(--ke-ink-strong);font-size:16px}
.ke-bk-sum span{font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-root .ke-bk-sum a{flex:none;display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:999px;background:var(--color-primary);color:var(--color-primary-contrast);font-weight:700;text-decoration:none}
@media (max-width:820px){.ke-bk ul{grid-template-columns:1fr}}
@media (max-width:560px){.ke-bk-sum{flex-direction:column;align-items:stretch;padding:14px}.ke-bk-sum span{display:none}.ke-root .ke-bk-sum a{justify-content:center}.ke-bk li{grid-template-columns:52px 1fr auto;gap:10px}.ke-bk-pic{width:52px;height:52px}.ke-bk-q button{width:34px}}
`
