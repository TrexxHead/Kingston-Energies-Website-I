'use client'

import { label, input, muted } from '@/app/my-energy/_components/ui'
import { ROOF_LABEL, ROOF_TYPES, isSloped, type RoofType } from '@/lib/energy/engine/solar'
import { buildingAspects, nearestAspect, type Pt, type RoofShape } from '@/lib/energy/engine/roofLayout'
import CompassDial from './CompassDial'

/** One part of a home's roof: its material, slopes, direction, pitch and level. */
export interface Part {
  type: RoofType
  shape: RoofShape | 'unsure'
  facing: number
  pitch: string
  /** Eaves above the main part, in metres. */
  level: number
  /** Panels on every slope instead of the sunniest. */
  all: boolean
  /** Leave this part clear of panels. */
  none?: boolean
}
export const newPart = (type: RoofType = 'flat', pitch = '20'): Part => ({ type, shape: 'unsure', facing: 0, pitch, level: 0, all: false })
export const FLOOR_M = 3

const SHAPES: [RoofShape, string, string][] = [
  ['one', 'One slope', 'M4 26 L44 10 V26 Z'],
  ['two', 'Two slopes', 'M4 26 L24 8 L44 26 Z'],
  ['four', 'Four slopes', 'M4 26 L16 9 H32 L44 26 Z M16 9 L20 26 M32 9 L28 26'],
]

export function PartSettings({ part, outline, main, onChange }: { part: Part; outline: Pt[] | undefined; main: boolean; onChange: (p: Partial<Part>) => void }) {
  const sloped = isSloped(part.type)
  return (
    <div style={{ display: 'grid', gap: 14 }} data-testid="roof-part">
      <fieldset style={plain}>
        <legend style={label}>Roof type</legend>
        <div style={row}>
          {ROOF_TYPES.map((t) => (
            <button key={t} type="button" className="ke-chip" aria-pressed={part.type === t} onClick={() => onChange({ type: t })}>{ROOF_LABEL[t]}</button>
          ))}
        </div>
      </fieldset>
      {!main && (
        <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'start', fontSize: 14 }}>
          <input type="checkbox" checked={!!part.none} onChange={(e) => onChange({ none: e.target.checked })} style={{ marginTop: 3 }} /> No panels on this part
        </label>
      )}
      {!main && (
        <fieldset style={plain}>
          <legend style={label}>Is this part higher or lower than your main roof?</legend>
          <div style={row}>
            {([[0, 'Same level'], [FLOOR_M, 'A floor higher'], [-FLOOR_M, 'A floor lower']] as const).map(([v, t]) => (
              <button key={v} type="button" className="ke-chip" aria-pressed={part.level === v} onClick={() => onChange({ level: v })}>{t}</button>
            ))}
          </div>
        </fieldset>
      )}
      {sloped && (
        <>
          <fieldset style={plain}>
            <legend style={label}>What shape is it?</legend>
            <div style={{ ...row, gap: 8 }}>
              {SHAPES.map(([v, t, d]) => (
                <button key={v} type="button" className="ke-shape" aria-pressed={part.shape === v} onClick={() => onChange({ shape: v })}>
                  <svg viewBox="0 0 48 32" width="48" height="32" aria-hidden><path d={d} fill="currentColor" fillOpacity={0.16} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" /></svg>
                  {t}
                </button>
              ))}
            </div>
            {part.shape === 'unsure' && <small style={{ ...muted, fontSize: 12.5 }}>Until you pick one, we assume two slopes.</small>}
          </fieldset>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 14, alignItems: 'center' }}>
            <CompassDial value={outline ? nearestAspect(outline, part.facing) : part.facing} options={outline ? buildingAspects(outline) : undefined} onChange={(facing) => onChange({ facing })} />
            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <label htmlFor="s-pitch" style={label}>Roof pitch (°)</label>
                <input id="s-pitch" style={input} inputMode="numeric" value={part.pitch} onChange={(e) => onChange({ pitch: e.target.value.replace(/[^\d.]/g, '') })} />
              </div>
              {part.shape !== 'one' && (
                <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'start', fontSize: 14 }}>
                  <input type="checkbox" checked={part.all} onChange={(e) => onChange({ all: e.target.checked })} style={{ marginTop: 3 }} /> Use the other slopes too
                </label>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
const plain = { border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 } as const
const row = { display: 'flex', gap: 8, flexWrap: 'wrap' } as const

/** For duplexes, townhouses and rows: cut the building into homes and pick one. */
export function SharedBuilding({ homes, mine, long, onChange }: { homes: number; mine: number; long: boolean; onChange: (homes: number, mine: number) => void }) {
  return (
    <details open={homes > 1 || long} data-testid="shared-building">
      <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>Is your home joined to others?</summary>
      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        {long && homes < 2 && <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>This outline is long. If it holds several homes, pick out yours.</p>}
        <div>
          <label htmlFor="s-homes" style={label}>Homes under this one roof</label>
          <select id="s-homes" style={input} value={homes} onChange={(e) => onChange(Number(e.target.value), 0)}>
            <option value={1}>Only mine</option>
            {Array.from({ length: 11 }, (_, i) => <option key={i} value={i + 2}>{i + 2} homes</option>)}
          </select>
        </div>
        {homes > 1 && (
          <fieldset style={plain}>
            <legend style={label}>Which one is yours? It lights up on the map.</legend>
            <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 4 }}>
              {Array.from({ length: homes }, (_, i) => (
                <button key={i} type="button" className="ke-home" aria-pressed={mine === i} aria-label={`Home ${i + 1} of ${homes}`} onClick={() => onChange(homes, i)}>{i + 1}</button>
              ))}
            </div>
            <small style={{ ...muted, fontSize: 12.5 }}>We cut the building evenly. If yours is wider or narrower, use “Edit outline” to move the corners.</small>
          </fieldset>
        )}
      </div>
    </details>
  )
}
