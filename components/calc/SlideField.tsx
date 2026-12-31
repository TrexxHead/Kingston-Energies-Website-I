'use client'

import { useId, type CSSProperties } from 'react'
import { input, label } from '@/app/my-energy/_components/ui'

/**
 * A number you can slide or type. Until it's set, the slider rests at the
 * low end, greyed, and nothing is assumed.
 */
export default function SlideField({ id, text, unit, value, onChange, min, max, step = 1, hint, picks }: {
  id?: string
  text: string
  unit: string
  value: string
  onChange: (v: string) => void
  min: number
  max: number
  step?: number
  hint?: string
  /** One-tap starting points, e.g. “Small car”. */
  picks?: { label: string; value: number }[]
}) {
  const auto = useId()
  const fid = id ?? auto
  const n = Number(value.replace(/,/g, ''))
  const set = value.trim() !== '' && Number.isFinite(n)
  const at = set ? Math.min(max, Math.max(min, n)) : min
  return (
    <div className="ke-sf">
      <style>{CSS}</style>
      <div className="ke-sf-top">
        <label htmlFor={fid} style={{ ...label, margin: 0 }}>{text}</label>
        <span className="ke-sf-box"><input id={fid} style={{ ...input, '--w': `${Math.max(84, String(max).length * 11 + 36)}px` } as CSSProperties} inputMode="decimal" value={value} placeholder="–" onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))} /> <small>{unit}</small></span>
      </div>
      <input type="range" aria-label={`${text}, slider`} min={min} max={max} step={step} value={at} style={{ '--p': `${((at - min) / (max - min)) * 100}%` } as CSSProperties} aria-valuetext={set ? `${value} ${unit}` : 'Not set'} data-unset={!set || undefined} onChange={(e) => onChange(e.target.value)} />
      {picks && (
        <div className="ke-sf-picks">
          {picks.map((p) => <button key={p.label} type="button" aria-pressed={set && n === p.value} onClick={() => onChange(String(p.value))}>{p.label}</button>)}
        </div>
      )}
      {hint && <small className="ke-sf-hint">{hint}</small>}
    </div>
  )
}

const CSS = `
.ke-sf{display:grid;gap:8px}
.ke-sf-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ke-sf-box{display:flex;align-items:center;gap:8px;flex:none}
.ke-sf-box input{width:var(--w)!important;text-align:right}
.ke-sf-box small{font-size:12.5px;color:var(--ke-dark-text-muted);min-width:58px}
.ke-sf>input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:28px;margin:0;background:transparent;cursor:pointer}
.ke-sf>input::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(to right,var(--ke-green-400) var(--p),rgb(var(--ke-fg-rgb) / .2) var(--p))}
.ke-sf>input::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(to right,var(--ke-green-400) var(--p),rgb(var(--ke-fg-rgb) / .2) var(--p))}
.ke-sf>input::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-9px;border-radius:50%;background:#fff;border:1px solid rgb(0 0 0 / .18);box-shadow:0 2px 6px rgb(0 0 0 / .28)}
.ke-sf>input::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:1px solid rgb(0 0 0 / .18);box-shadow:0 2px 6px rgb(0 0 0 / .28)}
.ke-sf>input:focus-visible{outline:2px solid var(--ke-focus,#3f8ae0);outline-offset:2px;border-radius:8px}
.ke-sf>input[data-unset]{opacity:.45}
.ke-sf-picks{display:flex;flex-wrap:wrap;gap:6px}
.ke-sf-picks button{min-height:32px;padding:4px 12px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:transparent;color:var(--ke-dark-text);font-size:13px;cursor:pointer}
.ke-sf-picks button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 16%,transparent)}
.ke-sf-hint{font-size:12.5px;line-height:1.45;color:var(--ke-dark-text-muted)}
`
