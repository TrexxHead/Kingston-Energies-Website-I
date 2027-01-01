'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Mountain, Plus, Trash2 } from 'lucide-react'
import { EQUIPMENT, facingVector, fromLocalMetres, shadedAt, sunAt, type EquipmentKind, type PanelCell, type PlanSection, type Pt } from '@/lib/energy/engine/roofLayout'
import { behindHill, sunHours, type Ground, type Neighbour } from '@/lib/energy/engine/surroundings'
import type { Picked } from './RoofScene'
import type { Tree } from './tree'
import { fmt } from '@/app/my-energy/_components/ui'

const RoofScene = dynamic(() => import('./RoofScene'), { ssr: false, loading: () => <div className="ke-rv-wait" role="status">Building your roof…</div> })

const SEASONS = [['Jun', 172, 'June'], ['Mar', 80, 'March'], ['Dec', 355, 'December']] as const
const QUICK: [EquipmentKind, string][] = [['water_tank', 'Water tank'], ['ac_unit', 'AC unit'], ['solar_heater', 'Solar heater'], ['dish', 'Dish']]
const clock = (h: number) => {
  const m = Math.round((h % 1) * 60)
  const H = Math.floor(h)
  return `${((H + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${H < 12 ? 'am' : 'pm'}`
}

export interface Around {
  near: Neighbour[]
  heights: Record<string, number>
  onHeight: (id: string, aboveM: number) => void
  onNoneHigher: () => void
  trees: Tree[]
  onAddTree: () => void
  onTree: (index: number, t: Partial<Tree> | null) => void
  ground: Ground | null
  /** The sun data already has the hills in it. */
  hillsInSunData: boolean
}
const TALLER = [[0, 'Not higher'], [3, '+1 floor'], [6, '+2 floors']] as const
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The roof from above (or in 3D) with its panels, whatever stands on and round it, and where the shade falls. */
export default function RoofView({ plan, chosen, latDeg, kept, shadeLost, around, onPanel, onMove, onAdd, onRemove }: {
  plan: PlanSection[]
  chosen: { section: number; cell: PanelCell }[]
  latDeg: number
  /** Share of direct sun kept, by month, and the share of the year's output lost. */
  kept: number[]
  shadeLost: number
  /** Null for a roof entered as measurements, which has no place on the map. */
  around: Around | null
  /** Take one panel off, or put one in a free place. `section` is the face it's on. */
  onPanel: (section: number, cell: PanelCell) => void
  /** `part` is the roof section the item stands on. */
  onMove: (part: number, index: number, x: number, y: number) => void
  onAdd: (kind: EquipmentKind) => void
  onRemove: (part: number, index: number) => void
}) {
  const [view, setView] = useState<'angle' | 'top'>('top')
  const [zoom, setZoom] = useState(1)
  const [day, setDay] = useState<number>(355)
  const [hour, setHour] = useState(10)
  const [picking, setPicking] = useState(false)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<Picked | null>(null)
  const face = selected?.kind === 'item' ? plan.find((s) => s.part === selected.section) : undefined
  const item = selected?.kind === 'item' ? face?.obstacles[selected.index] : undefined
  const tree = selected?.kind === 'tree' ? around?.trees[selected.index] : undefined
  const house = selected?.kind === 'near' ? around?.near.find((n) => n.id === selected.id) : undefined
  const { vec } = sunAt(latDeg, day, hour)
  const hill = !!around?.ground && vec[2] > 0 && behindHill(vec, around.ground.horizon)
  const shaded = useMemo(() => shadedAt(plan, chosen, latDeg, day, hour), [plan, chosen, latDeg, day, hour])
  const nudge = (dx: number, dy: number) => {
    if (selected?.kind === 'tree' && tree) {
      const [lng, lat] = fromLocalMetres([dx * 2, dy * 2], tree)
      return around!.onTree(selected.index, { lng, lat })
    }
    if (selected?.kind !== 'item' || !item) return
    onMove(selected.section, selected.index, item.x + dx, item.y + dy)
  }
  const size = plan.every((s) => s.part === 0) ? sides(plan[0]) : null
  const month = SEASONS.find((s) => s[1] === day)![2]
  const items = plan.reduce((a, s) => a + (s.first ? s.obstacles.length : 0), 0)
  const now = hill ? 'The sun is behind a hill at this time.' : shaded ? `${shaded} of ${chosen.length} panels are in shade at this time.` : 'No panel is in shade at this time.'
  const worst = kept.reduce((w, k, i) => (k < kept[w] ? i : w), 0)
  const winter = around?.ground ? sunHours(latDeg, 355, around.ground.horizon) : null
  const late = winter ? winter.from - winter.openFrom > 0.4 : false
  const early = winter ? winter.openTo - winter.to > 0.4 : false
  const name = item ? EQUIPMENT[item.kind].label : 'Tree'
  const row = (n: Neighbour) => (
    <li key={n.id} data-on={selected?.kind === 'near' && selected.id === n.id ? '' : undefined}>
      <span>{n.attached ? 'Joined to you' : `${Math.max(1, Math.round(n.distanceM))} m away`}, {n.side}</span>
      <span className="ke-rv-seg is-plain" role="group" aria-label={`Building to the ${n.side}, ${n.attached ? 'joined to yours' : `${Math.round(n.distanceM)} m away`}: how high compared with your roof?`}>
        {TALLER.map(([m, t]) => <button key={m} type="button" aria-pressed={around!.heights[n.id] === m} onClick={() => (setSelected({ kind: 'near', id: n.id }), around!.onHeight(n.id, m))}>{t}</button>)}
      </span>
    </li>
  )

  return (
    <section className="ke-rv" data-testid="roof-view" aria-labelledby="rv-title">
      <style>{CSS}</style>
      <header>
        <h2 id="rv-title">Make it match your home</h2>
        <p>Tell us what’s on and round your roof. The panels move and the shade comes off your estimate.</p>
      </header>
      <div className="ke-rv-box">
        <div className="ke-rv-stage" role="img" aria-label={`Your roof ${view === 'top' ? 'from above' : 'in 3D'} with ${chosen.length} panel${chosen.length === 1 ? '' : 's'}${items ? `, ${items} item${items === 1 ? '' : 's'} on it` : ''}${around?.near.length ? ` and ${around.near.length} buildings round it` : ''}. At ${clock(hour)} in ${month}: ${now}`}>
          {failed ? <PlanDrawing plan={plan} chosen={chosen} /> : (
            <RoofScene plan={plan} chosen={chosen} near={around?.near ?? NONE} heights={around?.heights ?? NO_HEIGHTS} trees={around?.trees ?? NO_TREES} slope={around?.ground?.slope ?? LEVEL} latDeg={latDeg} day={day} hour={hour} view={view} zoom={zoom} onMove={onMove} onMoveTree={(i, lng, lat) => around?.onTree(i, { lng, lat })} selected={selected} onSelect={setSelected} onFail={() => setFailed(true)} spots={picking} onSpot={onPanel} />
          )}
        </div>
        {!failed && (
          <div className="ke-rv-top">
            <div className="ke-rv-seg" role="group" aria-label="View">
              <button type="button" aria-pressed={view === 'top'} onClick={() => setView('top')}>From above</button>
              <button type="button" aria-pressed={view === 'angle'} onClick={() => setView('angle')}>3D</button>
            </div>
            <div className="ke-rv-seg"><button type="button" aria-pressed={picking} aria-label={picking ? 'Done editing panels' : 'Edit panels'} onClick={() => (setPicking(!picking), setSelected(null))}>{picking ? 'Done' : <>Edit<span className="ke-rv-wide">&nbsp;panels</span></>}</button></div>
            <div className="ke-rv-seg">
              <button type="button" aria-label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((z) => Math.max(0.55, z / 1.35))}><Minus size={16} aria-hidden /></button>
              <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z * 1.35))}><Plus size={16} aria-hidden /></button>
            </div>
          </div>
        )}
        {picking && <p className="ke-rv-tip" role="status">Tap a panel to take it off, or a free place to add one.</p>}
        {!picking && (item || tree) && (
          <div className="ke-rv-pad" role="group" aria-label={`Move the ${name.toLowerCase()}`}>
            <b>{name}</b>
            <button type="button" aria-label="Move west" onClick={() => nudge(-0.5, 0)}><ArrowLeft size={16} aria-hidden /></button>
            <button type="button" aria-label="Move north" onClick={() => nudge(0, 0.5)}><ArrowUp size={16} aria-hidden /></button>
            <button type="button" aria-label="Move south" onClick={() => nudge(0, -0.5)}><ArrowDown size={16} aria-hidden /></button>
            <button type="button" aria-label="Move east" onClick={() => nudge(0.5, 0)}><ArrowRight size={16} aria-hidden /></button>
            <button type="button" aria-label={`Remove the ${name.toLowerCase()}`} onClick={() => { if (selected?.kind === 'item') onRemove(selected.section, selected.index); else if (selected?.kind === 'tree') around!.onTree(selected.index, null); setSelected(null) }}><Trash2 size={15} aria-hidden /></button>
          </div>
        )}
        {house && (
          <div className="ke-rv-pad is-house" role="group" aria-label={`Building to the ${house.side}`}>
            <b>Compared with your roof</b>
            {TALLER.map(([m, t]) => <button key={m} type="button" aria-pressed={around!.heights[house.id] === m} onClick={() => around!.onHeight(house.id, m)}>{t}</button>)}
          </div>
        )}
      </div>
      <div className="ke-rv-body">
        <div className="ke-rv-sun">
          <label htmlFor="rv-hour">Sun at <strong>{clock(hour)}</strong></label>
          <input id="rv-hour" type="range" min={6.5} max={17.5} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-valuetext={clock(hour)} />
          <div className="ke-rv-seg is-plain" role="group" aria-label="Time of year">
            {SEASONS.map(([t, d, m]) => <button key={t} type="button" aria-label={m} aria-pressed={day === d} onClick={() => setDay(d)}>{t}</button>)}
          </div>
        </div>
        <p className="ke-rv-now" role="status">
          {now} {shadeLost > 0.004 ? <strong>Over a year, shade takes about {Math.max(1, Math.round(shadeLost * 100))}% off, most in {MONTHS[worst]}.</strong> : null}
        </p>
        <div className="ke-rv-two">
          <div>
            <h3>On your roof</h3>
            <p>Add what’s up there, then drag it into place.</p>
            <div className="ke-rv-items">
              {QUICK.map(([k, t]) => <button key={k} type="button" onClick={() => { setSelected({ kind: 'item', section: 0, index: plan[0].obstacles.length }); onAdd(k) }}><Plus size={14} aria-hidden /> {t}</button>)}
            </div>
          </div>
          {around && (
            <div data-testid="around">
              <h3>Round your roof</h3>
              <p>{around.near.length ? 'Is anything higher than your roof? Tap it in the picture, or say how much below.' : 'Our map shows no buildings close by. Mark any trees that shade you.'}</p>
              <div className="ke-rv-items">
                {around.near.length > 0 && <button type="button" onClick={around.onNoneHigher} aria-pressed={around.near.every((n) => around.heights[n.id] === 0) && !around.trees.length}>Nothing is higher</button>}
                <button type="button" onClick={() => { setSelected({ kind: 'tree', index: around.trees.length }); around.onAddTree() }}><Plus size={14} aria-hidden /> Tree</button>
              </div>
              {around.trees.length > 0 && (
                <ul>
                  {around.trees.map((t, i) => (
                    <li key={i} data-on={selected?.kind === 'tree' && selected.index === i ? '' : undefined}>
                      <span>Tree {i + 1}</span>
                      <span className="ke-rv-seg is-plain" role="group" aria-label={`Tree ${i + 1}: how high above your roof?`}>
                        {([[2, 'Just over roof'], [5, 'Much taller']] as const).map(([m, w]) => <button key={m} type="button" aria-pressed={t.aboveM === m} onClick={() => (setSelected({ kind: 'tree', index: i }), around.onTree(i, { aboveM: m }))}>{w}</button>)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {around.near.length > 0 && <ul>{around.near.slice(0, 4).map(row)}</ul>}
              {around.near.length > 4 && (
                <details>
                  <summary>{around.near.length - 4} more nearby</summary>
                  <ul>{around.near.slice(4).map(row)}</ul>
                </details>
              )}
            </div>
          )}
        </div>
        {around?.ground && (around.ground.downhill || late || early) && (
          <p data-testid="hills">
            <Mountain size={15} aria-hidden /> {around.ground.downhill ? `The land here drops to the ${around.ground.downhill}. ` : ''}
            {late || early ? `In December, hills hide the sun ${[late ? `until about ${clock(Math.round(winter!.from * 4) / 4)}` : '', early ? `from about ${clock(Math.round(winter!.to * 4) / 4)}` : ''].filter(Boolean).join(' and ')}. ` : 'Hills don’t hide the sun here for long. '}
            {around.hillsInSunData ? 'The sun data already allows for this.' : 'This is taken off your estimate.'}
          </p>
        )}
        <details className="ke-rv-how">
          <summary>What this picture knows</summary>
          <p>
            {size ? `Your roof is about ${fmt(size[0], 1)} × ${fmt(size[1], 1)} m. ` : ''}Outlines of nearby buildings come from the map; newer ones may be missing. Their heights aren’t on any map we have, so grey ones stay flat until you tell us. A floor counts as 3 m, trees as 5 m wide, and tanks and units as typical sizes. The slope of the land comes from a terrain map with a point about every 70 m. A panel touched by a shadow counts as making nothing, so the shade figure is on the cautious side. A site visit confirms it all.
          </p>
        </details>
      </div>
    </section>
  )
}
const NONE: Neighbour[] = []
const NO_HEIGHTS: Record<string, number> = {}
const NO_TREES: Tree[] = []
const LEVEL: Pt = [0, 0]

function sides(s: PlanSection): [number, number] {
  const v = facingVector(s.aspectDeg)
  const span = (u: Pt) => { const d = s.poly.map((p) => p[0] * u[0] + p[1] * u[1]); return Math.max(...d) - Math.min(...d) }
  const [a, b] = [span(v), span([-v[1], v[0]])]
  return a > b ? [a, b] : [b, a]
}

/** Flat drawing for browsers without 3D. */
function PlanDrawing({ plan, chosen }: { plan: PlanSection[]; chosen: { section: number; cell: PanelCell }[] }) {
  return (
    <div className="ke-rv-flat">
      {plan.map((s, i) => {
        if (!s.first) return null
        const [xs, ys] = [s.poly.map((p) => p[0]), s.poly.map((p) => -p[1])]
        const [x, y] = [Math.min(...xs) - 1, Math.min(...ys) - 1]
        const pts = (r: Pt[]) => r.map((p) => `${p[0]},${-p[1]}`).join(' ')
        return (
          <svg key={i} viewBox={`${x} ${y} ${Math.max(...xs) - x + 1} ${Math.max(...ys) - y + 1}`} aria-hidden>
            <polygon points={pts(s.poly)} fill="#c9c7bf" stroke="#8d8a80" strokeWidth={0.12} />
            {chosen.filter((c) => plan[c.section].part === s.part).map((c, k) => <polygon key={k} points={pts(c.cell.corners)} fill="#12233f" stroke="#c4c9cd" strokeWidth={0.05} />)}
            {s.obstacles.map((o, k) => <rect key={k} x={o.x - o.lengthM / 2} y={-o.y - o.widthM / 2} width={o.lengthM} height={o.widthM} fill="#2a2d30" />)}
          </svg>
        )
      })}
    </div>
  )
}

const CSS = `
.ke-rv{position:relative;margin:0;border-radius:24px;overflow:hidden;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-rv-stage{position:relative;height:clamp(320px,52vh,560px);background:#dfe8e6}
.ke-rv-wait{position:absolute;inset:0;display:grid;place-items:center;color:#1d3345;font-size:14px;font-weight:600}
.ke-rv-top{position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;pointer-events:none}.ke-rv-top>*{pointer-events:auto}
.ke-rv-seg{display:inline-flex;gap:2px;padding:4px;border-radius:13px;background:rgb(255 255 255 / .9);box-shadow:0 6px 20px rgba(11,52,79,.22)}
.ke-rv-seg button{display:inline-grid;place-items:center;min-width:36px;height:34px;grid-auto-flow:column;padding:0 12px;border:0;border-radius:9px;background:none;color:#1f1f23;font-weight:600;font-size:13.5px;cursor:pointer}
.ke-rv-seg button[aria-pressed=true]{background:#1f1f23;color:#fff}.ke-rv-seg button:disabled{opacity:.35;cursor:default}
.ke-rv .ke-rv-tip{position:absolute;left:12px;right:12px;bottom:12px;width:fit-content;margin:0 auto;padding:8px 14px;border-radius:14px;background:rgb(31 31 35 / .9);color:#fff;font-size:13px;pointer-events:none;text-align:center}
.ke-rv-pad{position:absolute;top:66px;left:12px;display:flex;align-items:center;gap:2px;padding:4px 4px 4px 12px;border-radius:13px;background:rgb(31 31 35 / .9);color:#fff;font-size:13px}
.ke-rv-pad b{margin-right:6px;font-weight:600}.ke-rv-pad button{display:grid;place-items:center;width:34px;height:34px;border:0;border-radius:9px;background:none;color:#fff;cursor:pointer}.ke-rv-pad button:hover{background:rgb(255 255 255 / .16)}
.ke-rv-pad.is-house{flex-wrap:wrap;right:12px;width:fit-content;padding:4px 6px 4px 12px}.ke-rv-pad.is-house button{width:auto;padding:0 10px;font-weight:600;font-size:12.5px}.ke-rv-pad button[aria-pressed=true]{background:var(--ke-green-400);color:#0d1714}
.ke-rv header{padding:18px 18px 14px}.ke-rv h2{margin:0 0 4px;font-size:clamp(20px,2.4vw,26px);font-weight:700;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-rv h3{margin:0 0 2px;font-size:15.5px;font-weight:700;color:var(--ke-ink-strong)}
.ke-rv-box{position:relative}
.ke-rv-body{display:grid;gap:16px;padding:16px 18px 18px}
.ke-rv .ke-rv-now{font-size:14.5px;color:var(--ke-dark-text)}.ke-rv-now strong{color:var(--ke-ink-strong);font-weight:600}
.ke-rv-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:18px 28px}
.ke-rv-two .ke-rv-items{margin-top:10px}
.ke-rv ul{list-style:none;margin:10px 0 0;padding:0;display:grid}
.ke-rv li{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;padding:8px 0;border-top:1px solid var(--ke-dark-hairline);font-size:13.5px;color:var(--ke-dark-text)}
.ke-rv li[data-on]{box-shadow:-10px 0 0 -7px var(--ke-green-400)}
.ke-rv li .ke-rv-seg button{white-space:nowrap;min-height:32px;font-size:12.5px;padding:0 9px}
.ke-rv summary{cursor:pointer;font-size:13.5px;font-weight:600;color:var(--ke-accent-text);padding:6px 0}
.ke-rv [data-testid=hills] svg{display:inline-block;vertical-align:-3px;margin-right:4px}
.ke-rv-sun{display:flex;align-items:center;gap:14px}
.ke-rv-sun label{font-size:14px;color:var(--ke-dark-text-muted);white-space:nowrap;min-width:122px}.ke-rv-sun strong{color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-rv-sun input{flex:1;min-width:0;height:28px;margin:0;appearance:none;-webkit-appearance:none;background:linear-gradient(90deg,#e8743b,#f7c948 22%,#ffe9a8 50%,#f7c948 78%,#e8743b) center/100% 8px no-repeat;border-radius:14px;cursor:pointer}
.ke-rv-sun input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid #e09a00;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.ke-rv-sun input::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#fff;border:3px solid #e09a00;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.ke-rv-north{position:absolute;right:12px;bottom:12px;width:44px;height:44px;pointer-events:none;filter:drop-shadow(0 3px 8px rgba(11,52,79,.3))}
.ke-rv-seg.is-plain{padding:3px;background:rgb(var(--ke-fg-rgb) / .07);box-shadow:none}.ke-rv-seg.is-plain button{height:32px;padding:0 10px;color:var(--ke-dark-text)}.ke-rv-seg.is-plain button[aria-pressed=true]{background:var(--ke-green-400);color:#0d1714}
.ke-rv-items{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px;color:var(--ke-dark-text-muted)}
.ke-rv-items button{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 12px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:none;color:var(--ke-dark-text);font-weight:600;font-size:13px;cursor:pointer}.ke-rv-items button[aria-pressed=true]{background:var(--ke-green-400);border-color:var(--ke-green-400);color:#0d1714}
.ke-rv p{margin:0;font-size:13px;line-height:1.5;color:var(--ke-dark-text-muted)}
.ke-rv-flat{position:absolute;inset:60px 16px 16px;display:flex;gap:12px}.ke-rv-flat svg{flex:1;min-width:0;height:100%}
.ke-rv-seg button{white-space:nowrap}
@media (max-width:600px){.ke-rv-wide{display:none}.ke-rv-sun{flex-wrap:wrap;gap:8px 14px}.ke-rv-sun input{order:3;flex-basis:100%}.ke-rv-sun .ke-rv-seg{margin-left:auto}.ke-rv-stage{height:clamp(300px,46vh,420px)}}
`
