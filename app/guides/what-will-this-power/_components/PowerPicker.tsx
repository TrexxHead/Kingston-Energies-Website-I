'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { PICTURED, picSrc } from '@/lib/energy/appliancePictures'
import { KITS, kitFor, runsOn, type KitId } from '@/lib/energy/whatPowers'

const ITEMS = [
  { key: 'tablet', pic: 'tablet', name: 'Tablet' },
  ...PICTURED.map((p) => ({ key: p.key, pic: p.pic, name: p.name })),
]
const START = ['charging', 'tablet', 'router', 'fan', 'computer', 'tv', 'fridge', 'ac']

/** Tap a thing, see which of the three kinds of backup can run it. `wallOutletInStock` comes from the live shop. */
export default function PowerPicker({ wallOutletInStock }: { wallOutletInStock: boolean }) {
  const [key, setKey] = useState('fridge')
  const [all, setAll] = useState(false)
  const shown = all ? ITEMS : ITEMS.filter((i) => START.includes(i.key) || i.key === key).sort((a, b) => (START.indexOf(a.key) + 99) % 99 - (START.indexOf(b.key) + 99) % 99)
  const item = ITEMS.find((i) => i.key === key)!
  const k = kitFor(key)
  const watts = PICTURED.find((p) => p.key === key)?.watts ?? null

  return (
    <div className="ke-wp">
      <style>{CSS}</style>
      <div>
        <div className="ke-wp-tiles" role="group" aria-label="What do you want to run?">
          {shown.map((i) => (
            <button key={i.key} type="button" aria-pressed={i.key === key} onClick={() => setKey(i.key)} data-testid={`wp-${i.key}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picSrc(i.pic)} alt="" width={64} height={64} />
              {i.name}
            </button>
          ))}
        </div>
        <button type="button" className="ke-wp-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${ITEMS.length}`}</button>
      </div>

      <section className="ke-wp-ans" aria-live="polite" data-testid="wp-answer">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picSrc(item.pic)} alt="" width={92} height={92} />
          <div>
            <h2>{item.name}</h2>
            <p>{watts ? `Typically about ${Math.round(watts).toLocaleString('en-JM')} W. ` : key === 'charging' || key === 'tablet' ? '' : 'Power varies too much to guess; read the label. '}{k.why}</p>
          </div>
        </header>
        <ul>
          {(Object.keys(KITS) as KitId[]).map((id) => {
            const ok = runsOn(key, id)
            return (
              <li key={id} data-ok={ok}>
                <span aria-hidden>{ok ? <Check size={17} /> : <X size={17} />}</span>
                <div><strong>{KITS[id].name}</strong>{(!ok || k.note?.[id]) && <small>{ok ? k.note?.[id] : KITS[id].cannot}</small>}</div>
                <b>{ok ? 'Yes' : 'No'}</b>
              </li>
            )
          })}
        </ul>
        {k.start && <p className="ke-wp-start">{k.start}</p>}
        <div className="ke-wp-acts">
          {k.least === 'bank' ? (
            <Link href="/shop?category=powerbanks" className="is-main">See power banks</Link>
          ) : k.least === 'station' && wallOutletInStock ? (
            <Link href="/shop?category=stations" className="is-main">See power stations</Link>
          ) : (
            <Link href="/solar/design" className="is-main">Plan a home battery</Link>
          )}
          <Link href="/storm-ready#backup-runtime">How long would mine last?</Link>
        </div>
        {k.least === 'station' && !wallOutletInStock && <p className="ke-wp-stock">We don’t stock a power station with a wall socket right now. Ours charges by USB. If you already own one, check how long it would last.</p>}
      </section>
    </div>
  )
}

const CSS = `
.ke-wp{display:grid;grid-template-columns:1.1fr .9fr;gap:28px;align-items:start}
.ke-wp-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.ke-wp-tiles button{display:grid;justify-items:center;align-content:start;gap:6px;padding:14px 6px 12px;border-radius:18px;border:1.5px solid rgb(var(--ke-fg-rgb) / .12);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:13.5px;font-weight:600;line-height:1.2;cursor:pointer}
.ke-wp-tiles button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 14%,var(--ke-dark-card))}
.ke-wp-tiles img{width:64px;height:64px;object-fit:contain}
.ke-wp-more{min-height:44px;margin-top:6px;padding:0 4px;border:0;background:none;color:var(--ke-accent-text);font:inherit;font-weight:600;font-size:15px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.ke-wp-ans{display:grid;gap:16px;padding:22px;border-radius:24px;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-wp-ans header{display:flex;gap:16px;align-items:center}
.ke-wp-ans header img{width:92px;height:92px;object-fit:contain;flex:none}
.ke-wp-ans h2{margin:0;font-family:var(--font-display);font-weight:800;font-size:26px;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-wp-ans p{margin:6px 0 0;font-size:15px;line-height:1.5}
.ke-wp-ans ul{list-style:none;margin:0;padding:0}
.ke-wp-ans li{display:grid;grid-template-columns:32px 1fr auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid rgb(var(--ke-fg-rgb) / .1)}
.ke-wp-ans li>span{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:rgb(var(--ke-fg-rgb) / .08);color:var(--ke-dark-text-muted)}
.ke-wp-ans li[data-ok=true]>span{background:var(--ke-green-400);color:#06210f}
.ke-wp-ans li strong{display:block;color:var(--ke-ink-strong);font-size:16px}
.ke-wp-ans li small{display:block;font-size:13.5px;line-height:1.4;color:var(--ke-dark-text-muted)}
.ke-wp-ans li>b{font-family:var(--font-display);font-size:15px;color:var(--ke-dark-text-muted)}
.ke-wp-ans li[data-ok=true]>b{color:var(--ke-accent-text)}
.ke-wp-ans p.ke-wp-start{margin:0;padding:12px 14px;border-radius:14px;background:rgba(253,184,19,.12);font-size:14px;color:var(--ke-dark-text)}
.ke-wp-acts{display:flex;flex-wrap:wrap;gap:10px}
.ke-root .ke-wp-acts a{display:inline-flex;align-items:center;min-height:46px;padding:0 18px;border-radius:999px;border:1.5px solid rgb(var(--ke-fg-rgb) / .25);color:var(--ke-ink-strong);font-weight:700;font-size:15px;text-decoration:none}
.ke-root .ke-wp-acts a.is-main{background:var(--color-primary);border-color:var(--color-primary);color:var(--color-primary-contrast)}
.ke-wp-ans p.ke-wp-stock{margin:0;font-size:13.5px;color:var(--ke-dark-text-muted)}
@media (max-width:900px){.ke-wp{grid-template-columns:1fr;gap:18px}.ke-wp-ans{padding:18px}}
@media (max-width:520px){.ke-wp-tiles{gap:8px}.ke-wp-tiles img{width:52px;height:52px}.ke-wp-tiles button{font-size:12.5px;padding:10px 4px}}
`
