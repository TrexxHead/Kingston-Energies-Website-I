'use client'

import { Plus, Trash2, CheckCircle2, AlertTriangle, HelpCircle, XCircle } from 'lucide-react'
import { card, label, input, muted, h2, Btn, fmt } from '@/app/my-energy/_components/ui'
import { PARISHES } from '@/lib/map/parishes'
import { EQUIPMENT, EQUIPMENT_KINDS, ROOF_LAYOUT, type Equipment, type RoofUtilisation } from '@/lib/energy/engine/roofLayout'
import { ROOF_QUESTIONS, CONFIDENCE_LABEL, type RoofAnswers, type SuitabilityCheck, type ConfidenceResult } from '@/lib/energy/engine/roofSurvey'
import type { Assumption } from '@/lib/energy/engine/result'

/**
 * Rooftop details (audit §11): measured sections, what's on the roof, the
 * suitability questions, the utilisation breakdown and the confidence badge.
 * State lives in SolarEstimator; these only render it.
 */

export interface MeasuredSection {
  lengthM: string
  widthM: string
  facing: number
  pitch: string
}
export const newSection = (): MeasuredSection => ({ lengthM: '', widthM: '', facing: 0, pitch: '20' })

export const FACINGS: { label: string; aspect: number }[] = [
  { label: 'South', aspect: 0 },
  { label: 'South-east', aspect: -45 },
  { label: 'South-west', aspect: 45 },
  { label: 'East', aspect: -90 },
  { label: 'West', aspect: 90 },
  { label: 'North-east', aspect: -135 },
  { label: 'North-west', aspect: 135 },
  { label: 'North', aspect: 180 },
]

const num = (v: string) => v.replace(/[^\d.]/g, '')

export function MeasureRoof({
  sections,
  onChange,
  sloped,
  pinLabel,
  parish,
  onParish,
  onUse,
  onCancel,
  error,
}: {
  sections: MeasuredSection[]
  onChange: (s: MeasuredSection[]) => void
  sloped: boolean
  pinLabel: string | null
  parish: string
  onParish: (p: string) => void
  onUse: () => void
  onCancel: () => void
  error: string | null
}) {
  const set = (i: number, patch: Partial<MeasuredSection>) => onChange(sections.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  return (
    <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="measure-title" data-testid="measure-roof">
      <h2 id="measure-title" style={h2}>Enter your roof’s measurements</h2>
      <p style={{ ...muted, margin: 0 }}>
        Add each part of the roof you’d put panels on as a rectangle — length and width in metres (a tape measure or building plans work). {sloped ? 'Give each slope its own section with the way it faces; leave out faces that point north.' : ''}
      </p>
      {sections.map((s, i) => (
        <fieldset key={i} style={{ border: '1px solid var(--ke-dark-hairline)', borderRadius: 12, padding: 12, margin: 0, display: 'grid', gap: 8 }} data-testid={`measure-section-${i}`}>
          <legend style={{ ...label, padding: '0 6px' }}>Section {i + 1}</legend>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${sloped ? 4 : 2},minmax(0,1fr)) auto`, gap: 8, alignItems: 'end' }}>
            <div>
              <label htmlFor={`m-l-${i}`} style={label}>Length (m)</label>
              <input id={`m-l-${i}`} style={input} inputMode="decimal" value={s.lengthM} onChange={(e) => set(i, { lengthM: num(e.target.value) })} />
            </div>
            <div>
              <label htmlFor={`m-w-${i}`} style={label}>Width (m)</label>
              <input id={`m-w-${i}`} style={input} inputMode="decimal" value={s.widthM} onChange={(e) => set(i, { widthM: num(e.target.value) })} />
            </div>
            {sloped && (
              <>
                <div>
                  <label htmlFor={`m-f-${i}`} style={label}>Faces</label>
                  <select id={`m-f-${i}`} style={input} value={s.facing} onChange={(e) => set(i, { facing: Number(e.target.value) })}>
                    {FACINGS.map((f) => (
                      <option key={f.label} value={f.aspect}>{f.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`m-p-${i}`} style={label}>Pitch (°)</label>
                  <input id={`m-p-${i}`} style={input} inputMode="numeric" value={s.pitch} onChange={(e) => set(i, { pitch: num(e.target.value) })} />
                </div>
              </>
            )}
            <button type="button" className="ke-chip" onClick={() => onChange(sections.filter((_, j) => j !== i))} disabled={sections.length < 2} aria-label={`Remove section ${i + 1}`}>
              <Trash2 size={14} aria-hidden />
            </button>
          </div>
          {sloped && <small style={{ ...muted, fontSize: 12 }}>Measure along the slope’s horizontal edge and across, as seen from above (plan view).</small>}
        </fieldset>
      ))}
      <div>
        <button type="button" className="ke-chip" onClick={() => onChange([...sections, newSection()])} data-testid="measure-add">
          <Plus size={14} aria-hidden /> Add a section
        </button>
      </div>
      <div>
        <span style={label}>Where is it? (for sun data)</span>
        {pinLabel ? (
          <p style={{ ...muted, margin: 0 }}>Using your pin — {pinLabel}.</p>
        ) : (
          <select aria-label="Parish" style={input} value={parish} onChange={(e) => onParish(e.target.value)} data-testid="measure-parish">
            <option value="">Choose your parish…</option>
            {PARISHES.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}
      </div>
      {error && <p role="alert" style={{ ...muted, margin: 0, color: 'var(--ke-danger-text)' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn onClick={onUse}>Use these measurements</Btn>
        <Btn variant="ghost" onClick={onCancel}>Back to the map</Btn>
      </div>
    </section>
  )
}

const ICON = { ok: CheckCircle2, check: AlertTriangle, concern: XCircle, unknown: HelpCircle } as const
const TONE = { ok: 'var(--ke-accent-text)', check: 'var(--ke-amber-text)', concern: 'var(--ke-danger-text)', unknown: 'var(--ke-dark-text-muted)' } as const
const WORD = { ok: 'OK', check: 'Check', concern: 'Concern', unknown: 'Unknown' } as const

export function RoofQuestions({
  sloped,
  sunShare,
  onSunShare,
  measured,
  equipment,
  onEquipment,
  nothingOnRoof,
  onNothing,
  answers,
  onAnswer,
}: {
  sloped: boolean
  sunShare: 'half' | 'one' | 'unsure'
  onSunShare: (v: 'half' | 'one' | 'unsure') => void
  measured: boolean
  equipment: Equipment[]
  onEquipment: (e: Equipment[]) => void
  nothingOnRoof: boolean
  onNothing: (v: boolean) => void
  answers: RoofAnswers
  onAnswer: (a: RoofAnswers) => void
}) {
  const count = (k: Equipment['kind']) => equipment.find((e) => e.kind === k)?.count ?? 0
  const setCount = (k: Equipment['kind'], n: number, areaM2?: number) => {
    const rest = equipment.filter((e) => e.kind !== k)
    onEquipment(n > 0 ? [...rest, { kind: k, count: n, ...(k === 'other' ? { areaM2: areaM2 ?? equipment.find((e) => e.kind === 'other')?.areaM2 ?? 0 } : {}) }] : rest)
    if (n > 0) onNothing(false)
  }
  return (
    <details style={{ display: 'grid', gap: 10 }} data-testid="roof-questions" open>
      <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>About the roof — a few quick questions</summary>
      {sloped && !measured && (
        <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
          <legend style={label}>How much of the roof faces the sun?</legend>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([['half', 'About half (two or more slopes)'], ['one', 'All of it (one slope)'], ['unsure', 'Not sure']] as const).map(([v, t]) => (
              <button key={v} type="button" className="ke-chip" aria-pressed={sunShare === v} onClick={() => onSunShare(v)}>
                {t}
              </button>
            ))}
          </div>
          {sunShare === 'unsure' && <small style={{ ...muted, fontSize: 12 }}>We assume about half, as on most gable and hip roofs.</small>}
        </fieldset>
      )}
      <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }} data-testid="roof-equipment">
        <legend style={label}>What’s on the roof?</legend>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 6 }}>
          {EQUIPMENT_KINDS.map((k) => (
            <label key={k} style={{ ...muted, display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
              <input type="number" min={0} max={50} style={{ ...input, width: 56, padding: '6px 8px' }} value={count(k) || ''} placeholder="0" onChange={(e) => setCount(k, Math.max(0, Math.min(50, Math.floor(Number(e.target.value) || 0))))} aria-label={`${EQUIPMENT[k].label} count`} />
              {EQUIPMENT[k].label}
              {k === 'other' && count('other') > 0 && (
                <input
                  style={{ ...input, width: 70, padding: '6px 8px' }}
                  inputMode="decimal"
                  placeholder="m² each"
                  aria-label="Area of each, m²"
                  value={equipment.find((e) => e.kind === 'other')?.areaM2 || ''}
                  onChange={(e) => setCount('other', count('other'), Number(num(e.target.value)) || 0)}
                />
              )}
            </label>
          ))}
        </div>
        <label style={{ ...muted, display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
          <input type="checkbox" checked={nothingOnRoof} onChange={(e) => (onNothing(e.target.checked), e.target.checked && onEquipment([]))} data-testid="roof-nothing" /> Nothing on the roof
        </label>
        <small style={{ ...muted, fontSize: 12 }}>Typical sizes (e.g. a tank about 1.6 × 1.6 m) with {ROOF_LAYOUT.equipmentClearanceM} m kept clear around each. Drag them to their real spots on the roof picture above.</small>
      </fieldset>
      {ROOF_QUESTIONS.map((q) => (
        <fieldset key={q.id} style={{ border: 0, padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }} data-testid={`roof-q-${q.id}`}>
          <legend style={label}>{q.q}</legend>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {q.options.map(([v, t]) => (
              <button key={v} type="button" className="ke-chip" aria-pressed={answers[q.id] === v} onClick={() => onAnswer({ ...answers, [q.id]: v })}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </details>
  )
}

export function SuitabilityList({ checks }: { checks: SuitabilityCheck[] }) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }} data-testid="roof-suitability" aria-label="Roof checks">
      {checks.map((c) => {
        const I = ICON[c.status]
        return (
          <li key={c.id} style={{ display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.45 }} data-status={c.status}>
            <I size={16} aria-hidden style={{ color: TONE[c.status], flexShrink: 0, marginTop: 1 }} />
            <span style={muted}>
              <strong style={{ color: 'var(--ke-dark-text, #fff)' }}>{c.topic}</strong> <span style={{ color: TONE[c.status], fontWeight: 600 }}>({WORD[c.status]})</span> — {c.text}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function ConfidenceBadge({ c }: { c: ConfidenceResult }) {
  const steps = ['low', 'moderate', 'improved', 'verified'] as const
  const at = steps.indexOf(c.level)
  return (
    <div style={{ display: 'grid', gap: 6, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--ke-dark-hairline)' }} data-testid="roof-confidence" data-level={c.level}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ ...label, margin: 0 }}>Estimate confidence</span>
        <strong style={{ color: 'var(--ke-dark-text, #fff)' }}>{CONFIDENCE_LABEL[c.level]}</strong>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 4 }} aria-hidden>
        {steps.map((s, i) => (
          <i key={s} title={CONFIDENCE_LABEL[s]} style={{ height: 6, borderRadius: 3, background: i <= at ? 'var(--ke-green-400)' : 'var(--ke-dark-hairline)' }} />
        ))}
      </div>
      <small style={{ ...muted, fontSize: 12 }}>{c.reasons.join(' ')}</small>
      {c.next.length > 0 && <small style={{ ...muted, fontSize: 12 }}>To raise it: {c.next.join(' ')}</small>}
    </div>
  )
}

export function UtilisationTable({ u, assumptions, warnings, moduleAreaM2 }: { u: RoofUtilisation; assumptions: Assumption[]; warnings: string[]; moduleAreaM2: number }) {
  return (
    <figure style={{ margin: 0, display: 'grid', gap: 6 }} data-testid="roof-utilisation">
      <figcaption style={{ ...muted, fontSize: 12.5 }}>How much of the roof can take panels</figcaption>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <tbody>
          {u.steps.map((s) => (
            <tr key={s.id} style={{ borderTop: s.id === 'usable' ? '1px solid var(--ke-dark-hairline)' : undefined }}>
              <th scope="row" style={{ ...muted, textAlign: 'left', fontWeight: s.id === 'usable' || s.id === 'total' ? 600 : 400, padding: '4px 0' }}>
                {s.id === 'total' || s.id === 'usable' ? '' : '− '}
                {s.label}
              </th>
              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--ke-dark-text, #fff)', fontWeight: s.id === 'usable' ? 700 : 400 }}>{fmt(s.m2, 0)} m²</td>
            </tr>
          ))}
          <tr>
            <th scope="row" style={{ ...muted, textAlign: 'left', fontWeight: 600, padding: '4px 0' }}>Panels that fit</th>
            <td style={{ textAlign: 'right', color: 'var(--ke-dark-text, #fff)', fontWeight: 700 }} data-testid="roof-fit">
              {u.modules} ({fmt(u.kwp, 2)} kWp)
            </td>
          </tr>
        </tbody>
      </table>
      <small style={{ ...muted, fontSize: 12 }}>
        Laid out as whole {u.orientation === 'mixed' ? '' : `${u.orientation} `}panels: {u.fitted} fit inside the edge clearance{u.fitted !== u.modules ? `, then ${u.fitted - u.modules} come out for ${[u.steps[1].m2 > 0 ? 'rooftop equipment' : ''].filter(Boolean).join(' and ')}` : ''}. The rest of the usable area is gaps between rows and corners too small for a panel
        {u.modules > 0 ? ` (panels cover about ${fmt(u.modules * moduleAreaM2, 0)} m²)` : ''}.
      </small>
      <ul style={{ ...muted, fontSize: 12, margin: 0, paddingLeft: 18 }}>
        {assumptions.map((a) => (
          <li key={a.id}>{a.description}</li>
        ))}
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </figure>
  )
}
