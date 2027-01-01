'use client'

import { useEffect, useRef } from 'react'
import { Moon, Sun } from 'lucide-react'
import { input, label } from '@/app/my-energy/_components/ui'
import { fromTime, hourAt, parkedHours, sayTime, snapHalf, toTime, wrap24 } from '@/lib/charging/clock'

const C = 130
const at = (h: number, r: number): [number, number] => {
  const a = (h / 24) * 2 * Math.PI
  return [C + r * Math.sin(a), C - r * Math.cos(a)]
}
function arc(from: number, hours: number, r: number): string {
  const span = Math.min(hours, 23.98)
  const [x1, y1] = at(from, r)
  const [x2, y2] = at(from + span, r)
  return `M${x1},${y1} A${r},${r} 0 ${span > 12 ? 1 : 0} 1 ${x2},${y2}`
}

/**
 * The night on a 24-hour dial. Drag either end: when you plug in, and when
 * you leave. The bright arc is how much of that the chosen charger needs.
 */
export default function ChargeClock({ from, to, onChange, needHours, chargerLabel }: { from: number; to: number; onChange: (from: number, to: number) => void; needHours: number | null; chargerLabel: string | null }) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<'from' | 'to' | null>(null)
  // Phones ignore touch-action on SVG groups, so a drag on a handle would scroll the page.
  useEffect(() => {
    const el = svg.current
    const hold = (e: TouchEvent) => { if ((e.target as Element).closest('.ke-cc-h')) e.preventDefault() }
    el?.addEventListener('touchstart', hold, { passive: false })
    return () => el?.removeEventListener('touchstart', hold)
  }, [])
  const parked = parkedHours(from, to)
  const fits = needHours != null && needHours <= parked
  const set = (which: 'from' | 'to', h: number) => {
    const next = snapHalf(h)
    // The two ends never sit on top of each other.
    if (which === 'from') next !== to && onChange(next, to)
    else next !== from && onChange(from, next)
  }
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !svg.current) return
    const b = svg.current.getBoundingClientRect()
    set(drag.current, hourAt(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2))
  }
  const key = (which: 'from' | 'to', h: number) => (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, PageUp: 2, PageDown: -2 }[e.key]
    if (step == null) return
    e.preventDefault()
    set(which, h + step)
  }
  const handle = (which: 'from' | 'to', h: number, name: string, Icon: typeof Moon) => {
    const [x, y] = at(h, 98)
    return (
      <g
        role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={23.5} aria-valuenow={h} aria-valuetext={sayTime(h)}
        className="ke-cc-h" data-testid={`cc-${which}`} transform={`translate(${x} ${y})`} onKeyDown={key(which, h)}
        onPointerDown={(e) => { drag.current = which; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}
      >
        <circle r="24" fill="transparent" />
        <circle r="17" className="ke-cc-knob" />
        <Icon x={-8} y={-8} width={16} height={16} color="#0d1714" aria-hidden />
      </g>
    )
  }
  return (
    <div className="ke-cc" data-testid="charge-clock">
      <style>{CSS}</style>
      <svg ref={svg} viewBox="0 0 260 260" role="group" aria-label="When the car is parked at home">
        <circle cx={C} cy={C} r="98" className="ke-cc-ring" />
        {Array.from({ length: 24 }, (_, h) => {
          const [a, b] = [at(h, 80), at(h, h % 6 ? 76 : 72)]
          return <line key={h} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ke-cc-tick" />
        })}
        {[[0, '12 am'], [6, '6 am'], [12, 'noon'], [18, '6 pm']].map(([h, t]) => {
          const [x, y] = at(h as number, 57)
          return <text key={t} x={x} y={y + 4} textAnchor="middle" className="ke-cc-num">{t}</text>
        })}
        <path d={arc(from, parked, 98)} className="ke-cc-parked" />
        {needHours != null && needHours > 0 && <path d={arc(from, Math.min(needHours, parked), 98)} className="ke-cc-need" data-short={!fits || undefined} />}
        <text x={C} y={C - 2} textAnchor="middle" className="ke-cc-big">{parked % 1 ? parked.toFixed(1) : parked} h</text>
        <text x={C} y={C + 16} textAnchor="middle" className="ke-cc-num">parked</text>
        {handle('from', from, 'Plug in at', Moon)}
        {handle('to', to, 'Leave at', Sun)}
      </svg>
      <div className="ke-cc-side">
        <div className="ke-cc-times">
          <div>
            <label htmlFor="hc-from" style={label}>Plug in at</label>
            <input id="hc-from" type="time" step={1800} style={input} value={toTime(from)} onChange={(e) => { const h = fromTime(e.target.value); if (h != null && h !== to) onChange(wrap24(h), to) }} />
          </div>
          <div>
            <label htmlFor="hc-to" style={label}>Leave at</label>
            <input id="hc-to" type="time" step={1800} style={input} value={toTime(to)} onChange={(e) => { const h = fromTime(e.target.value); if (h != null && h !== from) onChange(from, wrap24(h)) }} />
          </div>
        </div>
        <p className="ke-cc-say" aria-live="polite" data-testid="cc-say">
          {needHours == null || !chargerLabel
            ? 'Drag the moon and the sun to your own evening and morning.'
            : fits
              ? <><strong>Done by about {sayTime(from + needHours)}.</strong> {chargerLabel} puts a day’s driving back with {(parked - needHours).toFixed(parked - needHours < 10 ? 1 : 0)} h to spare.</>
              : <><strong>Not enough time.</strong> {chargerLabel} needs {needHours.toFixed(1)} h, and the car is home for {parked} h.</>}
        </p>
      </div>
    </div>
  )
}

const CSS = `
.ke-cc{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:18px;align-items:center}
.ke-cc svg{width:100%;max-width:260px;height:auto;justify-self:center;overflow:visible;touch-action:pan-y}
.ke-cc svg svg{overflow:visible;pointer-events:none}
.ke-cc-ring{fill:none;stroke:rgb(var(--ke-fg-rgb) / .1);stroke-width:22}
.ke-cc-parked,.ke-cc-need{fill:none;stroke-width:22;stroke-linecap:round}
.ke-cc-parked{stroke:color-mix(in srgb,var(--ke-green-400) 34%,transparent)}
.ke-cc-need{stroke:var(--ke-green-400)}
.ke-cc-need[data-short]{stroke:#f2a33a}
.ke-cc-tick{stroke:rgb(var(--ke-fg-rgb) / .28);stroke-width:1.4}
.ke-cc-num{font-size:11px;fill:var(--ke-dark-text-muted)}
.ke-cc-big{font-family:var(--font-display);font-weight:800;font-size:26px;fill:var(--ke-ink-strong)}
.ke-cc-h{cursor:grab;touch-action:none;outline:none}
.ke-cc-h:active{cursor:grabbing}
.ke-cc-knob{fill:#fff;stroke:rgb(0 0 0 / .2);filter:drop-shadow(0 2px 4px rgb(0 0 0 / .3))}
.ke-cc-h:focus-visible .ke-cc-knob{stroke:var(--ke-focus,#3f8ae0);stroke-width:4}
.ke-cc-side{display:grid;gap:12px}
.ke-cc-times{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ke-cc-say{margin:0;font-size:14px;line-height:1.5;color:var(--ke-dark-text)}
.ke-cc-say strong{color:var(--ke-ink-strong)}
@media (max-width:560px){.ke-cc{grid-template-columns:1fr}}
`
