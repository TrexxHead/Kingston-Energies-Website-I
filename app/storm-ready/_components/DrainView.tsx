'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Range } from '@/lib/energy/engine'
import { chargeLeft } from '@/lib/storm/backup'
import { picSrc } from '@/lib/energy/appliancePictures'
import { fmt } from '@/app/my-energy/_components/ui'
import SquashSwitch from '@/components/motion/SquashSwitch'

/**
 * Drag through the outage and watch the battery go down. The curve is the
 * engine's own runtime range, spread evenly over time; the shaded band is its
 * low-to-high range. Switching something off shows the hours that buys.
 */
export interface DrainDevice {
  id: string
  name: string
  pic: string | null
  off: boolean
  share: number | null
  gain: number | null
}

const W = 320
const H = 96
const clock = (h: number) => (h >= 48 ? `${fmt(h / 24, 1)} days` : `${fmt(h, h % 1 && h < 24 ? 1 : 0)} h`)

export default function DrainView({ hours, outageHours, devices, onToggle }: { hours: Range | null; outageHours: number; devices: DrainDevice[]; onToggle: (id: string, on: boolean) => void }) {
  const outage = outageHours > 0 ? outageHours : (hours?.base ?? 12)
  const max = Math.max(outage, Math.min(hours?.high ?? 0, outage * 2)) || 12
  const step = max > 72 ? 1 : max > 24 ? 0.5 : 0.1
  const [t, setT] = useState(outage)
  const [playing, setPlaying] = useState(false)
  const raf = useRef(0)
  useEffect(() => setT(outage), [outage])
  useEffect(() => {
    if (!playing) return
    let from: number | null = null
    const tick = (now: number) => {
      from ??= now
      const p = Math.min(1, (now - from) / 4200)
      setT(Math.round((p * outage) / step) * step)
      if (p < 1) raf.current = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, outage, step])

  const at = Math.min(t, max)
  const left = hours ? chargeLeft(hours, at) : null
  const pct = left ? Math.round(left.base * 100) : 0
  const flat = !!left && left.base <= 0
  const x = (h: number) => (Math.min(h, max) / max) * W
  // Where a straight line from full at 0 to empty at `h` sits when it leaves the chart.
  const end = (h: number) => (h > max ? H * (max / h) : H)
  const line = (h: number) => `0,0 ${x(h)},${end(h)}`

  return (
    <div className="ke-dr" data-testid="br-drain" data-flat={flat || undefined}>
      <style>{CSS}</style>
      {hours && left && (
        <>
          <div className="ke-dr-top">
            <div className="ke-dr-bat" role="img" aria-label={`Battery at ${pct}% of what you can use, ${clock(at)} into the outage`}>
              <span style={{ height: `${left.base * 100}%` }} data-low={left.base < 0.2 || undefined} />
              <b>{pct}%</b>
            </div>
            <div className="ke-dr-say">
              <strong>{flat ? `Flat by ${clock(hours.base)}` : `${pct}% left`}</strong>
              <span>{clock(at)} into the outage{left.high > 0 && Math.round(left.low * 100) !== Math.round(left.high * 100) ? `, between ${Math.round(left.low * 100)}% and ${Math.round(left.high * 100)}%` : ''}</span>
            </div>
            <button type="button" className="ke-dr-play" aria-label={playing ? 'Pause' : 'Play the outage'} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
            </button>
          </div>
          <div className="ke-dr-chart">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
              <polygon className="ke-dr-band" points={`${line(hours.low)} ${hours.high > max && hours.low < max ? `${W},${H} ` : ''}${x(hours.high)},${end(hours.high)}`} />
              <polyline className="ke-dr-line" points={line(hours.base)} />
              <line className="ke-dr-at" x1={x(at)} x2={x(at)} y1={0} y2={H} />
            </svg>
            <input type="range" min={0} max={max} step={step} value={at} aria-label="Hours into the outage" aria-valuetext={`${clock(at)}: ${pct}% left`} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)) }} />
            <div className="ke-dr-axis" aria-hidden><span>Power goes</span><span>{clock(max)}</span></div>
          </div>
        </>
      )}
      <ul className="ke-dr-list">
        {devices.map((d) => (
          <li key={d.id} data-off={d.off || flat || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.pic ? <img src={picSrc(d.pic)} alt="" width={40} height={40} /> : <i aria-hidden />}
            <span id={`dr-${d.id}`}>
              {d.name}
              <small>{d.off ? 'Off for now' : d.share == null ? (hours ? 'Not counted yet' : 'On') : `${Math.max(1, Math.round(d.share * 100))}% of the draw${d.gain != null && d.gain >= 0.1 ? `. Off adds ${clock(Math.round(d.gain * 10) / 10)}` : ''}`}</small>
              {!d.off && d.share != null && <em style={{ width: `${d.share * 100}%` }} aria-hidden />}
            </span>
            <SquashSwitch checked={!d.off} onChange={(on) => onToggle(d.id, on)} label={`Keep ${d.name} on`} />
          </li>
        ))}
      </ul>
    </div>
  )
}

const CSS = `
.ke-dr{display:grid;gap:14px}
.ke-dr-top{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center}
.ke-dr-bat{position:relative;width:62px;height:92px;border-radius:14px;border:2.5px solid rgb(var(--ke-fg-rgb) / .45);padding:4px;display:flex;align-items:flex-end}
.ke-dr-bat::before{content:'';position:absolute;top:-9px;left:50%;translate:-50% 0;width:24px;height:7px;border-radius:4px 4px 0 0;background:rgb(var(--ke-fg-rgb) / .45)}
.ke-dr-bat span{display:block;width:100%;border-radius:8px;background:var(--ke-green-400);transition:height .18s linear,background .3s}
.ke-dr-bat span[data-low]{background:#f7941e}
.ke-dr-bat b{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;font-variant-numeric:tabular-nums;color:var(--ke-ink-strong)}
.ke-dr-bat b{text-shadow:0 0 6px var(--ke-dark-card),0 0 2px var(--ke-dark-card)}
.ke-dr-say{display:grid;gap:2px}
.ke-dr-say strong{font-family:var(--font-display);font-size:26px;font-weight:800;letter-spacing:-.02em;color:var(--ke-ink-strong);font-variant-numeric:tabular-nums}
.ke-dr-say span{font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-dr-play{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;border:0;background:var(--ke-green-400);color:#0d1714;cursor:pointer}
.ke-dr-chart{position:relative}
.ke-dr-chart svg{display:block;width:100%;height:96px;border-radius:10px;background:rgb(var(--ke-fg-rgb) / .04)}
.ke-dr-band{fill:var(--ke-green-400);opacity:.2}
.ke-dr-line{fill:none;stroke:var(--ke-green-400);stroke-width:2.5;vector-effect:non-scaling-stroke}
.ke-dr-at{stroke:var(--ke-ink-strong);stroke-width:1.5;vector-effect:non-scaling-stroke}
.ke-dr-chart input{-webkit-appearance:none;appearance:none;display:block;width:calc(100% + 26px);height:34px;margin:-17px -13px 0;background:transparent;cursor:ew-resize;touch-action:pan-y}
.ke-dr-chart input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:1px solid rgb(0 0 0 / .2);box-shadow:0 2px 8px rgb(0 0 0 / .3)}
.ke-dr-chart input::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#fff;border:1px solid rgb(0 0 0 / .2)}
.ke-dr-chart input:focus-visible{outline:2px solid var(--ke-focus,#3f8ae0);border-radius:10px}
.ke-dr-axis{display:flex;justify-content:space-between;font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-dr-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:0 18px}
.ke-dr-list li{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid rgb(var(--ke-fg-rgb) / .1)}
.ke-dr-list img{width:40px;height:40px;object-fit:contain;transition:filter .3s,opacity .3s}
.ke-dr-list li[data-off] img{filter:grayscale(1) brightness(.7);opacity:.5}
.ke-dr-list span[id]{display:grid;font-size:14px;color:var(--ke-ink-strong)}
.ke-dr-list small{font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-dr-list em{display:block;height:3px;margin-top:4px;border-radius:2px;background:var(--ke-green-400);transition:width .3s}
@media (prefers-reduced-motion:reduce){.ke-dr-bat span,.ke-dr-list em,.ke-dr-list img{transition:none}}
`
