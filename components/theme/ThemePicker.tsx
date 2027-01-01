'use client'

import { useEffect, useId, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { readThemePref, saveThemePref, THEME_EVENT, THEME_OPTIONS, type ThemePref } from '@/lib/theme'

const ICON = { light: Sun, dark: Moon, system: Monitor } as const

/** Colour mode choice (audit §23.3): a labelled radio group, works with keyboard and screen readers. */
export default function ThemePicker({ compact = false, semantic = false }: { compact?: boolean; semantic?: boolean }) {
  const [pref, setPref] = useState<ThemePref>('system')
  const id = useId()
  useEffect(() => {
    setPref(readThemePref())
    const on = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail ?? readThemePref())
    window.addEventListener(THEME_EVENT, on)
    return () => window.removeEventListener(THEME_EVENT, on)
  }, [])

  return (
    <fieldset className={`ke-theme-picker${semantic ? ' is-semantic' : ''}`} data-testid="theme-picker">
      <legend>Colour mode</legend>
      <div className="ke-theme-row">
        {THEME_OPTIONS.map((o) => {
          const Icon = ICON[o.value]
          return (
            <label key={o.value} className="ke-theme-opt" title={o.hint}>
              <input type="radio" name={`${id}-theme`} value={o.value} checked={pref === o.value} onChange={() => { setPref(o.value); saveThemePref(o.value) }} data-testid={`theme-${o.value}`} />
              <Icon size={14} aria-hidden />
              <span>{o.label}</span>
              {!compact && <small>{o.hint}</small>}
            </label>
          )
        })}
      </div>
      <style>{CSS}</style>
    </fieldset>
  )
}

const CSS = `
.ke-theme-picker{border:0;margin:0;padding:0;min-width:0}
.ke-theme-picker legend{font-family:var(--font-mono);font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:rgb(var(--ke-text-rgb) / .7);margin-bottom:8px;padding:0}
.ke-theme-row{display:flex;flex-wrap:wrap;gap:6px}
.is-semantic .ke-theme-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.is-semantic .ke-theme-opt{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;padding:12px 14px;border-radius:14px}
.is-semantic .ke-theme-opt small{grid-column:1/-1}
.ke-theme-opt{position:relative;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .16);color:var(--ke-dark-text);font-size:13px;font-weight:600;cursor:pointer}
.ke-theme-opt small{font-weight:400;color:rgb(var(--ke-text-rgb) / .7);font-size:12px}
.ke-theme-opt input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.ke-theme-opt:has(input:checked){border-color:var(--ke-green-500);background:color-mix(in srgb,var(--ke-green-500) 16%,transparent)}
.ke-theme-picker.is-semantic legend{color:var(--color-text-muted)}
.ke-theme-picker.is-semantic .ke-theme-opt small{color:var(--color-text-secondary)}
.ke-theme-picker.is-semantic .ke-theme-opt{color:var(--color-text);border-color:var(--color-border-strong)}
.ke-theme-picker.is-semantic .ke-theme-opt:has(input:checked){border-color:var(--color-primary);background:var(--color-primary-soft)}
.ke-theme-opt:has(input:focus-visible){outline:2px solid var(--ke-blue-400);outline-offset:2px}
`
