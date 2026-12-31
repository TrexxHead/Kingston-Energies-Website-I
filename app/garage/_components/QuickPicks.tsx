'use client'

import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import Glide from '@/components/motion/Glide'
import { PICK_BRANDS, POPULAR_PICKS, QUICK_PICKS, searchPicks, type QuickPick } from '@/lib/vehicles/quickPicks'

const KIND = { bev: 'Electric', phev: 'Plug-in hybrid', hev: 'Hybrid' } as const

/** Tap the car you drive. Anything not pictured goes through search, VIN or typing it in. */
export default function QuickPicks({ onPick, onOther }: { onPick: (p: QuickPick) => void; onOther: () => void }) {
  const [brand, setBrand] = useState<string | null>(null)
  const [text, setText] = useState('')
  const searching = text.trim().length > 0
  const list = searching ? searchPicks(text) : brand ? QUICK_PICKS.filter((p) => p.make === brand) : POPULAR_PICKS
  return (
    <section aria-labelledby="qp-title" style={{ display: 'grid', gap: 16 }} data-testid="quick-picks">
      <style>{CSS}</style>
      <div className="ke-qp-top">
        <h2 id="qp-title" className="ke-qp-h">Which one do you drive?</h2>
        <label className="ke-qp-search">
          <Search size={17} aria-hidden />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Make or model" aria-label="Search cars by make or model" />
        </label>
      </div>
      <div className="ke-qp-brands" role="group" aria-label="Brand">
        <Glide bg="color-mix(in srgb, var(--ke-green-400) 16%, transparent)" border="var(--ke-green-400)" />
        {[null, ...PICK_BRANDS].map((b) => (
          <button key={b ?? 'popular'} type="button" aria-pressed={!searching && brand === b} onClick={() => { setBrand(b); setText('') }}>
            {b ?? 'Popular'}
          </button>
        ))}
      </div>
      <p className="ke-sr-only" role="status">{list.length} {list.length === 1 ? 'car' : 'cars'} shown</p>
      <ul className="ke-qp" key={searching ? 'search' : (brand ?? 'popular')}>
        {list.map((p, i) => (
          <li key={p.id} style={{ '--i': Math.min(i, 10) } as React.CSSProperties}>
            <button type="button" onClick={() => onPick(p)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/images/cars/${p.photo.slug}-t.webp`} width={480} height={Math.round((480 * p.photo.h) / p.photo.w)} alt="" loading={i < 6 ? 'eager' : 'lazy'} draggable={false} />
              <span><strong>{p.model}</strong> {p.make}{p.aka ? `, also ${p.aka}` : ''}</span>
              <em data-kind={p.powertrain}>{KIND[p.powertrain]}</em>
            </button>
          </li>
        ))}
        <li style={{ '--i': Math.min(list.length, 10) } as React.CSSProperties}>
          <button type="button" className="is-other" onClick={onOther} data-testid="quick-other">
            <Plus size={26} aria-hidden />
            <span><strong>{searching && !list.length ? 'Not pictured yet' : 'Something else'}</strong> Search the US list, use a VIN or type it in</span>
          </button>
        </li>
      </ul>
    </section>
  )
}

const CSS = `
.ke-qp-top{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between}
.ke-qp-h{margin:0;font-family:var(--font-display);font-weight:700;font-size:24px;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-qp-search{flex:0 1 280px;display:flex;align-items:center;gap:8px;height:44px;padding:0 14px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .28);background:var(--ke-dark-card);color:var(--ke-dark-text-muted)}
.ke-qp-search:focus-within{border-color:var(--ke-green-400);box-shadow:0 0 0 2px color-mix(in srgb,var(--ke-green-400) 40%,transparent)}
.ke-qp-search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:var(--ke-ink-strong);font-size:16px}
.ke-qp-search input::placeholder{color:var(--ke-dark-text-muted);opacity:1}
.ke-qp-brands{position:relative;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:2px 16px;-webkit-mask:linear-gradient(90deg,transparent,#000 16px calc(100% - 28px),transparent);mask:linear-gradient(90deg,transparent,#000 16px calc(100% - 28px),transparent)}
.ke-qp-brands::-webkit-scrollbar{display:none}
.ke-qp-brands button{position:relative;flex:none;height:40px;padding:0 16px;border-radius:999px;border:1px solid var(--ke-dark-hairline);background:transparent;color:var(--ke-dark-text);font-weight:600;font-size:14px;cursor:pointer}
.ke-qp{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.ke-qp li{animation:ke-qp-in .4s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i) * 28ms)}
@keyframes ke-qp-in{from{opacity:0;transform:translateY(10px)}}
.ke-qp li,.ke-qp button{width:100%;height:100%}
.ke-qp button{position:relative;display:grid;align-content:space-between;gap:8px;padding:38px 14px 14px;border-radius:18px;border:1px solid var(--ke-dark-hairline);background:radial-gradient(90% 60% at 50% 62%,rgb(var(--ke-fg-rgb) / .07),transparent),var(--ke-dark-card);color:var(--ke-dark-text-muted);text-align:left;font-size:13px;line-height:1.35;cursor:pointer;transition:border-color .15s}
.ke-qp button:hover{border-color:var(--ke-green-400)}
.ke-qp img{width:100%;height:auto;align-self:end;filter:drop-shadow(0 8px 6px rgba(0,0,0,.28));transition:transform .4s cubic-bezier(.2,.8,.2,1)}
.ke-qp button:hover img{transform:translateX(8px)}
.ke-qp strong{display:block;font-size:16px;color:var(--ke-ink-strong)}
.ke-qp em{position:absolute;top:12px;left:14px;font-style:normal;font-size:12px;font-weight:600;color:var(--ke-accent-text)}
.ke-qp em[data-kind=phev]{color:var(--ke-info-text)}
.ke-qp em[data-kind=hev]{color:var(--ke-dark-text-muted)}
.ke-qp .is-other{padding-top:14px;align-content:center;justify-items:start;border-style:dashed;border-color:rgb(var(--ke-fg-rgb) / .28);min-height:150px}
.ke-qp .is-other svg{color:var(--ke-accent-text)}
@media (max-width:520px){.ke-qp{grid-template-columns:1fr 1fr;gap:10px}.ke-qp button{padding:34px 11px 12px}.ke-qp em{left:11px;top:11px}.ke-qp-search{flex-basis:100%}}
@media (prefers-reduced-motion:reduce){.ke-qp li{animation:none}.ke-qp button:hover img{transform:none}}
`
