'use client'

import { useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronDown, Minus, Plus, X } from 'lucide-react'
import { input } from '@/app/my-energy/_components/ui'
import { PICTURED, pictureFor, picSrc, type PicturedAppliance } from '@/lib/energy/appliancePictures'
import SlideField from '@/components/calc/SlideField'

/**
 * Tap a picture to keep that thing running. It arrives with the reference
 * table's typical watts and hours, marked "typical" until they're changed;
 * things with no honest typical figure ask for the label.
 */
export interface Row {
  id: string
  name: string
  quantity: number
  motor: boolean
  w: string
  h: string
  st?: string
  /** Which picture tile this came from. */
  key?: string
  pic?: string | null
  /** Watts / hours are still our typical starting figure. */
  tw?: boolean
  th?: boolean
}

const newId = () => Math.random().toString(36).slice(2, 10)
const digits = (v: string) => v.replace(/[^\d.,]/g, '')
const FIRST = 8

const rowFrom = (a: PicturedAppliance): Row => ({
  id: newId(), key: a.key, pic: a.pic, name: a.name, motor: a.motor, quantity: a.quantity,
  w: a.watts != null ? String(a.watts) : '', h: a.hours != null ? String(a.hours) : '', st: '', tw: a.watts != null, th: a.hours != null,
})

export default function DevicePicker({ rows, setRows }: { rows: Row[]; setRows: Dispatch<SetStateAction<Row[]>> }) {
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const setRow = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const chosen = new Set(rows.map((r) => r.key))
  const tiles = PICTURED.filter((a, i) => all || i < FIRST || chosen.has(a.key))

  function tap(a: PicturedAppliance) {
    if (chosen.has(a.key)) return setRows((rs) => rs.filter((r) => r.key !== a.key))
    if (rows.length >= 20) return
    const row = rowFrom(a)
    setRows((rs) => [...rs, row])
    if (a.watts == null) setOpen(row.id) // it needs its label figure before it can count
  }

  return (
    <div className="ke-dp">
      <style>{CSS}</style>
      <div className="ke-dp-tiles" role="group" aria-label="Things to keep running">
        {tiles.map((a) => (
          <button key={a.key} type="button" aria-pressed={chosen.has(a.key)} onClick={() => tap(a)} data-testid={`dp-${a.key}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picSrc(a.pic)} alt="" width={64} height={64} loading="lazy" />
            <span>{a.name}</span>
          </button>
        ))}
      </div>
      <div className="ke-dp-more">
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}>{all ? 'Show fewer' : `Show all ${PICTURED.length}`}</button>
        <button
          type="button"
          disabled={rows.length >= 20}
          onClick={() => {
            const id = newId()
            setRows((rs) => [...rs, { id, name: '', quantity: 1, motor: false, w: '', h: '', st: '' }])
            setOpen(id)
          }}
        >
          <Plus size={14} aria-hidden /> Something else
        </button>
      </div>

      {rows.length > 0 && (
        <ul className="ke-dp-list">
          {rows.map((r) => {
            const pic = r.pic ?? pictureFor(r.name)
            const name = r.name.trim() || 'New item'
            const isOpen = open === r.id
            const ready = r.w.trim() !== '' && r.h.trim() !== ''
            return (
              <li key={r.id} data-open={isOpen || undefined}>
                <div className="ke-dp-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {pic ? <img src={picSrc(pic)} alt="" width={36} height={36} /> : <i aria-hidden />}
                  <button type="button" className="ke-dp-name" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                    <strong>{name}</strong>
                    <small data-warn={!ready || undefined}>{ready ? `${r.w} W, ${r.h} h a day${r.tw || r.th ? ' · typical' : ''}` : 'Add the watts from its label'}</small>
                    <ChevronDown size={16} aria-hidden />
                  </button>
                  <span className="ke-dp-qty">
                    <button type="button" aria-label={`One less ${name}`} disabled={r.quantity <= 1} onClick={() => setRow(r.id, { quantity: r.quantity - 1 })}><Minus size={14} aria-hidden /></button>
                    <output aria-label={`${name} quantity`}>{r.quantity}</output>
                    <button type="button" aria-label={`One more ${name}`} disabled={r.quantity >= 50} onClick={() => setRow(r.id, { quantity: r.quantity + 1 })}><Plus size={14} aria-hidden /></button>
                  </span>
                </div>
                {isOpen && (
                  <div className="ke-dp-edit">
                    {!r.key && <input aria-label="What is it?" style={input} value={r.name} onChange={(e) => setRow(r.id, { name: e.target.value.slice(0, 60) })} placeholder="What is it? e.g. Fish tank pump" />}
                    <SlideField text="Watts" unit={r.tw ? 'W, typical' : 'W'} value={r.w} onChange={(v) => setRow(r.id, { w: digits(v), tw: false })} min={0} max={Math.max(500, Math.ceil(Number(r.w || 0) / 500) * 500 * 2)} step={5} hint={r.tw ? 'Your label may say something different.' : undefined} />
                    <SlideField text="Hours a day drawing power" unit={r.th ? 'h, typical' : 'h'} value={r.h} onChange={(v) => setRow(r.id, { h: digits(v), th: false })} min={0} max={24} step={0.1} hint={r.motor && /fridge|freezer/i.test(r.name) ? 'The compressor cycles, so this is less than 24.' : undefined} />
                    <label className="ke-dp-check"><input type="checkbox" checked={r.motor} onChange={(e) => setRow(r.id, { motor: e.target.checked })} /> It has a motor or compressor</label>
                    {r.motor && (
                      <label className="ke-dp-check">
                        Start-up watts, if the label gives them
                        <input aria-label={`${name} start-up watts`} style={{ ...input, width: 90 }} inputMode="numeric" placeholder="W" value={r.st ?? ''} onChange={(e) => setRow(r.id, { st: digits(e.target.value) })} />
                      </label>
                    )}
                    <button type="button" className="ke-dp-del" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><X size={14} aria-hidden /> Remove {name}</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const CSS = `
.ke-dp{display:grid;gap:12px}
.ke-dp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px}
.ke-dp-tiles button{display:grid;justify-items:center;align-content:space-between;gap:4px;min-height:104px;padding:8px 4px;border-radius:14px;border:1.5px solid rgb(var(--ke-fg-rgb) / .12);background:rgb(var(--ke-fg-rgb) / .04);color:var(--ke-dark-text);font:inherit;font-size:12.5px;line-height:1.2;cursor:pointer;transition:transform .16s cubic-bezier(.2,.8,.2,1),border-color .16s,background .16s}
.ke-dp-tiles img{width:62px;height:62px;object-fit:contain;transition:transform .3s cubic-bezier(.34,1.56,.64,1)}
.ke-dp-tiles button:active{transform:scale(.96)}
.ke-dp-tiles button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 16%,transparent);color:var(--ke-ink-strong);font-weight:600}
.ke-dp-tiles button[aria-pressed=true] img{transform:scale(1.08)}
.ke-dp-tiles button:focus-visible{outline:2px solid var(--ke-focus,#3f8ae0);outline-offset:2px}
.ke-dp-more{display:flex;gap:18px}
.ke-dp-more button{display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:0;border:0;background:none;color:var(--ke-accent-text);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ke-dp-list{list-style:none;margin:0;padding:0;display:grid}
.ke-dp-list li{border-top:1px solid rgb(var(--ke-fg-rgb) / .1)}
.ke-dp-row{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:56px}
.ke-dp-row>img{width:36px;height:36px;object-fit:contain}
.ke-dp-name{position:relative;display:grid;gap:1px;text-align:left;padding:6px 22px 6px 0;border:0;background:none;color:var(--ke-ink-strong);font:inherit;cursor:pointer;min-width:0}
.ke-dp-name strong{font-size:14.5px;font-weight:600}
.ke-dp-name small{font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-dp-name small[data-warn]{color:var(--ke-warn-text)}
.ke-dp-name svg{position:absolute;right:0;top:50%;translate:0 -50%;color:var(--ke-dark-text-muted);transition:rotate .2s}
.ke-dp-name[aria-expanded=true] svg{rotate:180deg}
.ke-dp-qty{display:flex;align-items:center}
.ke-dp-qty button{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:transparent;color:var(--ke-ink-strong);cursor:pointer}
.ke-dp-qty button:disabled{opacity:.35;cursor:default}
.ke-dp-qty output{min-width:28px;text-align:center;font-variant-numeric:tabular-nums;font-size:14.5px;color:var(--ke-ink-strong)}
.ke-dp-edit{display:grid;gap:14px;padding:4px 0 16px}
.ke-dp-check{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--ke-dark-text)}
.ke-dp-del{justify-self:start;display:inline-flex;align-items:center;gap:5px;min-height:32px;padding:0;border:0;background:none;color:var(--ke-danger-text);font:inherit;font-size:13.5px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.ke-dp-tiles button,.ke-dp-tiles img{transition:none}}
`
