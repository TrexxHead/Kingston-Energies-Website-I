'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, Trash2 } from 'lucide-react'
import { EQUIPMENT, facingVector, shadedAt, type EquipmentKind, type PanelCell, type PlanSection, type Pt } from '@/lib/energy/engine/roofLayout'
import { aspectText, type RoofType } from '@/lib/energy/engine/solar'
import { fmt } from '@/app/my-energy/_components/ui'

const RoofScene = dynamic(() => import('./RoofScene'), { ssr: false, loading: () => <div className="ke-rv-wait" role="status">Building your roof…</div> })

const SEASONS = [['Jun', 172, 'June'], ['Mar', 80, 'March'], ['Dec', 355, 'December']] as const
const QUICK: [EquipmentKind, string][] = [['water_tank', 'Water tank'], ['ac_unit', 'AC unit'], ['solar_heater', 'Solar heater'], ['dish', 'Dish']]
const clock = (h: number) => {
  const m = Math.round((h % 1) * 60)
  const H = Math.floor(h)
  return `${((H + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${H < 12 ? 'am' : 'pm'}`
}

/** The roof with its panels, the sun moving over it, and the tanks and units to drag into place. */
export default function RoofView({ plan, chosen, roofType, latDeg, onMove, onAdd, onRemove }: {
  plan: PlanSection[]
  chosen: { section: number; cell: PanelCell }[]
  roofType: RoofType
  latDeg: number
  onMove: (section: number, index: number, x: number, y: number) => void
  onAdd: (kind: EquipmentKind) => void
  onRemove: (section: number, index: number) => void
}) {
  const [view, setView] = useState<'angle' | 'top'>('angle')
  const [zoom, setZoom] = useState(1)
  const [day, setDay] = useState<number>(355)
  const [hour, setHour] = useState(10)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<{ section: number; index: number } | null>(null)
  const picked = selected ? plan[selected.section]?.obstacles[selected.index] : undefined
  const shaded = useMemo(() => shadedAt(plan, chosen, latDeg, day, hour), [plan, chosen, latDeg, day, hour])
  const nudge = (dx: number, dy: number) => {
    if (!selected || !picked) return
    // "Up" on the pad is away from the side the panels face, matching the opening view.
    const v = facingVector(plan[selected.section].aspectDeg)
    onMove(selected.section, selected.index, picked.x - v[0] * dy - v[1] * dx, picked.y - v[1] * dy + v[0] * dx)
  }
  const size = plan.length === 1 ? sides(plan[0]) : null
  const month = SEASONS.find((s) => s[1] === day)![2]
  const items = plan.reduce((a, s) => a + s.obstacles.length, 0)

  return (
    <figure className="ke-rv" data-testid="roof-view">
      <style>{CSS}</style>
      <div className="ke-rv-stage" role="img" aria-label={`Your roof in 3D with ${chosen.length} panels facing ${aspectText(plan[0]?.aspectDeg ?? 0)}${items ? ` and ${items} other item${items === 1 ? '' : 's'}` : ''}. ${shaded ? `${shaded} in shade` : 'No panel is shaded by anything on the roof'} at ${clock(hour)} in ${month}.`}>
        {failed ? <PlanDrawing plan={plan} chosen={chosen} /> : (
          <RoofScene plan={plan} chosen={chosen} roofType={roofType} latDeg={latDeg} day={day} hour={hour} view={view} zoom={zoom} onMove={onMove} selected={selected} onSelect={setSelected} onFail={() => setFailed(true)} />
        )}
      </div>
      {!failed && (
        <div className="ke-rv-top">
          <div className="ke-rv-seg" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'angle'} onClick={() => setView('angle')}>3D</button>
            <button type="button" aria-pressed={view === 'top'} onClick={() => setView('top')}>From above</button>
          </div>
          <div className="ke-rv-seg">
            <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.35))}><Minus size={16} aria-hidden /></button>
            <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z * 1.35))}><Plus size={16} aria-hidden /></button>
          </div>
        </div>
      )}
      {selected && picked && (
        <div className="ke-rv-pad" role="group" aria-label={`Move the ${EQUIPMENT[picked.kind].label.toLowerCase()}`}>
          <b>{EQUIPMENT[picked.kind].label}</b>
          <button type="button" aria-label="Move left" onClick={() => nudge(-0.5, 0)}><ArrowLeft size={16} aria-hidden /></button>
          <button type="button" aria-label="Move back" onClick={() => nudge(0, 0.5)}><ArrowUp size={16} aria-hidden /></button>
          <button type="button" aria-label="Move forward" onClick={() => nudge(0, -0.5)}><ArrowDown size={16} aria-hidden /></button>
          <button type="button" aria-label="Move right" onClick={() => nudge(0.5, 0)}><ArrowRight size={16} aria-hidden /></button>
          <button type="button" aria-label={`Remove the ${EQUIPMENT[picked.kind].label.toLowerCase()}`} onClick={() => (onRemove(selected.section, selected.index), setSelected(null))}><Trash2 size={15} aria-hidden /></button>
        </div>
      )}
      <figcaption>
        <div className="ke-rv-sun">
          <label htmlFor="rv-hour">Sun at <strong>{clock(hour)}</strong></label>
          <input id="rv-hour" type="range" min={6.5} max={17.5} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-valuetext={clock(hour)} />
          <div className="ke-rv-seg is-plain" role="group" aria-label="Time of year">
            {SEASONS.map(([t, d, name]) => <button key={t} type="button" aria-label={name} aria-pressed={day === d} onClick={() => setDay(d)}>{t}</button>)}
          </div>
        </div>
        <div className="ke-rv-items">
          <span>On your roof:</span>
          {QUICK.map(([k, t]) => <button key={k} type="button" onClick={() => onAdd(k)}><Plus size={14} aria-hidden /> {t}</button>)}
        </div>
        <p>
          {items > 0 ? (shaded ? `${shaded} panel${shaded === 1 ? ' is' : 's are'} in shade at this time. ` : 'Nothing on the roof shades the panels at this time. ') : ''}
          {items > 0 ? 'Drag each item to where it really is. Its size is typical.' : 'Add what’s up there and the panels move round it.'}
          {size ? ` Roof about ${fmt(size[0], 1)} × ${fmt(size[1], 1)} m.` : ''} Walls and garden are only for looks. Trees and nearby buildings aren’t shown.
        </p>
      </figcaption>
    </figure>
  )
}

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
        const [xs, ys] = [s.poly.map((p) => p[0]), s.poly.map((p) => -p[1])]
        const [x, y] = [Math.min(...xs) - 1, Math.min(...ys) - 1]
        const pts = (r: Pt[]) => r.map((p) => `${p[0]},${-p[1]}`).join(' ')
        return (
          <svg key={i} viewBox={`${x} ${y} ${Math.max(...xs) - x + 1} ${Math.max(...ys) - y + 1}`} aria-hidden>
            <polygon points={pts(s.poly)} fill="#c9c7bf" stroke="#8d8a80" strokeWidth={0.12} />
            {chosen.filter((c) => c.section === i).map((c, k) => <polygon key={k} points={pts(c.cell.corners)} fill="#12233f" stroke="#c4c9cd" strokeWidth={0.05} />)}
            {s.obstacles.map((o, k) => <rect key={k} x={o.x - o.lengthM / 2} y={-o.y - o.widthM / 2} width={o.lengthM} height={o.widthM} fill="#2a2d30" />)}
          </svg>
        )
      })}
    </div>
  )
}

const CSS = `
.ke-rv{position:relative;margin:0;border-radius:24px;overflow:hidden;background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline)}
.ke-rv-stage{position:relative;height:clamp(320px,52vh,560px);background:linear-gradient(#8fc3ea,#d8ebf3 62%,#dfe6d2)}
[data-theme=dark] .ke-rv-stage{background:linear-gradient(#4f86b5,#a9c9dc 62%,#aebb9c)}
.ke-rv-wait{position:absolute;inset:0;display:grid;place-items:center;color:#1d3345;font-size:14px;font-weight:600}
.ke-rv-top{position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;pointer-events:none}.ke-rv-top>*{pointer-events:auto}
.ke-rv-seg{display:inline-flex;gap:2px;padding:4px;border-radius:13px;background:rgb(255 255 255 / .9);box-shadow:0 6px 20px rgba(11,52,79,.22)}
.ke-rv-seg button{display:inline-grid;place-items:center;min-width:36px;height:34px;padding:0 12px;border:0;border-radius:9px;background:none;color:#1f1f23;font-weight:600;font-size:13.5px;cursor:pointer}
.ke-rv-seg button[aria-pressed=true]{background:#1f1f23;color:#fff}.ke-rv-seg button:disabled{opacity:.35;cursor:default}
.ke-rv-pad{position:absolute;top:66px;left:12px;display:flex;align-items:center;gap:2px;padding:4px 4px 4px 12px;border-radius:13px;background:rgb(31 31 35 / .9);color:#fff;font-size:13px}
.ke-rv-pad b{margin-right:6px;font-weight:600}.ke-rv-pad button{display:grid;place-items:center;width:34px;height:34px;border:0;border-radius:9px;background:none;color:#fff;cursor:pointer}.ke-rv-pad button:hover{background:rgb(255 255 255 / .16)}
.ke-rv figcaption{display:grid;gap:12px;padding:16px 18px 18px}
.ke-rv-sun{display:flex;align-items:center;gap:14px}
.ke-rv-sun label{font-size:14px;color:var(--ke-dark-text-muted);white-space:nowrap;min-width:122px}.ke-rv-sun strong{color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-rv-sun input{flex:1;min-width:0;height:28px;margin:0;appearance:none;-webkit-appearance:none;background:linear-gradient(90deg,#e8743b,#f7c948 22%,#ffe9a8 50%,#f7c948 78%,#e8743b) center/100% 8px no-repeat;border-radius:14px;cursor:pointer}
.ke-rv-sun input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid #e09a00;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.ke-rv-sun input::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#fff;border:3px solid #e09a00;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.ke-rv-north{position:absolute;right:12px;bottom:12px;width:44px;height:44px;pointer-events:none;filter:drop-shadow(0 3px 8px rgba(11,52,79,.3))}
.ke-rv-seg.is-plain{padding:3px;background:rgb(var(--ke-fg-rgb) / .07);box-shadow:none}.ke-rv-seg.is-plain button{height:32px;padding:0 10px;color:var(--ke-dark-text)}.ke-rv-seg.is-plain button[aria-pressed=true]{background:var(--ke-green-400);color:#0d1714}
.ke-rv-items{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:14px;color:var(--ke-dark-text-muted)}
.ke-rv-items button{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 12px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:none;color:var(--ke-dark-text);font-weight:600;font-size:13px;cursor:pointer}
.ke-rv p{margin:0;font-size:13px;line-height:1.5;color:var(--ke-dark-text-muted)}
.ke-rv-flat{position:absolute;inset:60px 16px 16px;display:flex;gap:12px}.ke-rv-flat svg{flex:1;min-width:0;height:100%}
@media (max-width:600px){.ke-rv-sun{flex-wrap:wrap;gap:8px 14px}.ke-rv-sun input{order:3;flex-basis:100%}.ke-rv-sun .ke-rv-seg{margin-left:auto}.ke-rv-stage{height:clamp(300px,46vh,420px)}}
`
