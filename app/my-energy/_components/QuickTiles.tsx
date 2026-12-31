'use client'

import { Check } from 'lucide-react'
import { PICTURED, picSrc } from '@/lib/energy/appliancePictures'
import { quickAddDevice } from '@/lib/energy/quickAdd'
import { muted } from './ui'

const TILES = PICTURED.flatMap((p) => {
  const name = quickAddDevice(p.key)?.name
  return name ? [{ ...p, saved: name }] : []
}).slice(0, 12)

/** Tap what you own. Each arrives with the reference table's typical figures, marked "Assumed". */
export default function QuickTiles({ names, onAdd }: { names: string[]; onAdd: (key: string) => void }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <style>{CSS}</style>
      <div className="ke-qt" role="group" aria-label="Add what you own">
        {TILES.map((t) => {
          const have = names.filter((n) => n === t.saved).length
          return (
            <button key={t.key} type="button" onClick={() => onAdd(t.key)} data-on={have > 0 || undefined} aria-label={`Add ${t.name}${have ? `, ${have} on your list` : ''}`} data-testid={`qt-${t.key}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picSrc(t.pic)} alt="" width={56} height={56} loading="lazy" />
              <span>{t.name}</span>
              {have > 0 && <i aria-hidden>{have > 1 ? have : <Check size={13} />}</i>}
            </button>
          )
        })}
      </div>
      <span style={{ ...muted, fontSize: 12.5 }}>These start with typical figures, marked “Assumed” until you put in your own label or meter reading.</span>
    </div>
  )
}

const CSS = `
.ke-qt{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.ke-qt button{position:relative;display:grid;justify-items:center;gap:4px;padding:10px 4px;border-radius:16px;border:1.5px solid rgb(var(--ke-fg-rgb) / .12);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:12.5px;cursor:pointer;transition:transform .15s}
.ke-qt button:active{transform:scale(.96)}
.ke-qt button[data-on]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 12%,var(--ke-dark-card))}
.ke-qt img{width:56px;height:56px;object-fit:contain}
.ke-qt i{position:absolute;top:6px;right:6px;display:grid;place-items:center;min-width:20px;height:20px;border-radius:10px;background:var(--ke-green-400);color:#0d1714;font:700 12px/1 system-ui}
`
