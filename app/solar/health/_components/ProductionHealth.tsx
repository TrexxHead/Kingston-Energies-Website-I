'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CircleCheck, TriangleAlert, CircleX, Info, Upload, Image as ImageIcon, Keyboard } from 'lucide-react'
import { card, label, input, muted, h2, fmt } from '@/app/my-energy/_components/ui'
import { PARISHES } from '@/lib/map/parishes'
import { FACINGS } from '@/app/solar/_components/RoofDetails'
import { systemHealth, type DailyReading, type HealthVerdict } from '@/lib/energy/engine/health'
import { splitCsv, readProduction, parseDate, type CsvTable } from '@/lib/solar/productionCsv'
import { toReadings, type ProductionReading } from '@/lib/solar/productionReading'
import type { SpecificYield } from '@/lib/energy/engine/solar'
import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, serverMessage, type FailureKind } from '@/lib/net/loadState'
import { aspectText } from '@/lib/energy/engine/solar'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'
import Glide from '@/components/motion/Glide'

/**
 * Health from daily production (audit §12): import the inverter app's CSV,
 * a screenshot, or type the days; compare 7 / 30 / 90 days with PVGIS's
 * typical output for the place, month, tilt and direction.
 */

const KEY = 'ke-solar-health-v1'
type Source = 'csv' | 'shot' | 'type'

const TONE: Record<HealthVerdict, 'good' | 'note' | 'warn' | 'bad'> = {
  insufficient: 'note',
  healthy: 'good',
  short_dip: 'note',
  recent_low: 'warn',
  persistent_low: 'bad',
  curtailed: 'note',
  seasonal_low: 'warn',
  high: 'note',
}
const INSPECT = { no: 'Not needed now', if_no_change: 'Only if it doesn’t improve', yes: 'Recommended' } as const

function parseTyped(text: string, start: string): DailyReading[] {
  // Either "date, kWh" lines, or a start date plus one number per day.
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean)
  const dated = lines.map((l) => {
    const m = l.match(/^(.+?)[,;\t ]+([\d.]+)\s*$/)
    const date = m ? parseDate(m[1]) : null
    return date && m ? { date, kwh: Number(m[2]) } : null
  })
  if (dated.length && dated.every(Boolean)) return dated as DailyReading[]
  const nums = text.split(/[\s,;]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return []
  return nums.map((kwh, i) => {
    const d = new Date(`${start}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + i)
    return { date: d.toISOString().slice(0, 10), kwh }
  })
}

export default function ProductionHealth() {
  const [kwp, setKwp] = useState('')
  const [parish, setParish] = useState('')
  const [tilt, setTilt] = useState('15')
  const [aspect, setAspect] = useState(0)
  const [age, setAge] = useState('')
  const [zeroExport, setZeroExport] = useState(false)
  const [batteryFull, setBatteryFull] = useState(false)
  const [source, setSource] = useState<Source>('shot')
  const [table, setTable] = useState<CsvTable | null>(null)
  const [cols, setCols] = useState<{ dateCol?: number; kwhCol?: number }>({})
  const [cumulative, setCumulative] = useState(false)
  const [shot, setShot] = useState<{ state: 'idle' | 'reading' | 'error'; msg?: string; reading?: ProductionReading }>({ state: 'idle' })
  const [shotMonth, setShotMonth] = useState('')
  const [typed, setTyped] = useState('')
  const [typedStart, setTypedStart] = useState('')
  const [excluded, setExcluded] = useState<string[]>([])
  const [typical, setTypical] = useState<{ state: 'idle' | 'loading' | 'ok' | 'error'; y?: SpecificYield; attribution?: string; kind?: FailureKind; msg?: string | null }>({ state: 'idle' })
  const [typicalAttempt, setTypicalAttempt] = useState(0)

  // Remember the system (not the readings) on this device.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (s) (setKwp(s.kwp ?? ''), setParish(s.parish ?? ''), setTilt(s.tilt ?? '15'), setAspect(s.aspect ?? 0), setAge(s.age ?? ''), setZeroExport(!!s.zeroExport), setBatteryFull(!!s.batteryFull))
    } catch {
      /* storage unavailable */
    }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ kwp, parish, tilt, aspect, age, zeroExport, batteryFull }))
    } catch {
      /* storage unavailable */
    }
  }, [kwp, parish, tilt, aspect, age, zeroExport, batteryFull])

  // Typical output for the place, tilt and direction (PVGIS).
  useEffect(() => {
    const p = PARISHES.find((x) => x.id === parish)
    if (!p) return setTypical({ state: 'idle' })
    const t = Math.min(60, Math.max(0, Number(tilt) || 15))
    const ctrl = new AbortController()
    setTypical({ state: 'loading' })
    fetchJson<{ yield: SpecificYield; attribution: string }>(`/api/solar/yield?lat=${p.center.lat}&lng=${p.center.lng}&tilt=${t}&aspect=${aspect}&loss=14`, { signal: ctrl.signal, timeoutMs: 25_000 })
      .then((j) => setTypical({ state: 'ok', y: j.yield, attribution: j.attribution }))
      .catch((e) => !ctrl.signal.aborted && setTypical({ state: 'error', kind: classifyFailure(e, navigator.onLine !== false), msg: serverMessage(e) }))
    return () => ctrl.abort()
  }, [parish, tilt, aspect, typicalAttempt])

  const csv = useMemo(() => (table ? readProduction(table, { ...cols, cumulative }) : null), [table, cols, cumulative])
  const fromShot = useMemo(() => (shot.reading ? toReadings(shot.reading, /^\d{4}-\d{2}$/.test(shotMonth) ? shotMonth : null) : null), [shot.reading, shotMonth])
  const readings: DailyReading[] = source === 'csv' ? (csv?.readings ?? []) : source === 'shot' ? (fromShot?.readings ?? []) : parseTyped(typed, typedStart)

  // Each day's actual sunlight for the years the readings cover (NASA POWER).
  // Optional: without it the check falls back to the long-term average.
  const years = useMemo(() => [...new Set(readings.map((r) => r.date.slice(0, 4)))].sort().slice(-3).join(','), [readings])
  const [sun, setSun] = useState<{ ratios: Record<string, number>; attribution: string } | null>(null)
  const [sunFailed, setSunFailed] = useState(false)
  useEffect(() => {
    setSun(null)
    setSunFailed(false)
    if (!parish || !years) return
    const ctrl = new AbortController()
    Promise.all(years.split(',').map((y) => fetchJson<{ ratios: Record<string, number>; attribution: string }>(`/api/solar/daily-sun?parish=${parish}&year=${y}`, { signal: ctrl.signal, timeoutMs: 25_000 })))
      .then((all) => setSun({ ratios: Object.assign({}, ...all.map((a) => a.ratios)), attribution: all[0].attribution }))
      .catch(() => !ctrl.signal.aborted && setSunFailed(true))
    return () => ctrl.abort()
  }, [parish, years])

  const result = useMemo(
    () =>
      readings.length && typical.y && kwp.trim()
        ? systemHealth({
            readings,
            kwp: Number(kwp),
            typical: { monthly: typical.y.monthly, monthlySd: typical.y.monthlySd, monthlyIrradiation: typical.y.monthlyIrradiation },
            ageYears: Number(age) || 0,
            zeroExport,
            batteryOftenFull: batteryFull,
            excluded,
            sun: sun?.ratios,
          })
        : null,
    [readings, typical.y, kwp, age, zeroExport, batteryFull, excluded, sun], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // "How this was worked out" (audit §24.2).
  const usedDays = readings.filter((r) => !excluded.includes(r.date)).length
  const healthWorkings = buildWorkings({
    method: [
      'Expected each day = system size × the typical kWh per kWp for that month at your parish and angle ÷ days in the month, less panel ageing.',
      sun ? 'Where NASA has published it, that day’s sunlight ÷ the usual for the month scales the day’s expected output, so a cloudy week isn’t read as a fault.' : '',
      `Each 7, 30 and 90-day window gets an expected range from ${typical.y && !typical.y.monthlySd ? 'an assumed 8% monthly spread (this source gives none)' : 'the source’s own year-to-year spread'}, wider for shorter windows because one week’s weather varies more than a season’s.`,
      'Days with almost no output are set aside as downtime (outage, inverter off, missing data), not counted as low output.',
      'Performance ratio = kWh made ÷ (kWp × sunlight on the panels); about 0.75–0.85 is normal.',
      zeroExport && batteryFull ? 'With zero export and a battery that is often full, the inverter holds the panels back — that is treated as curtailment, not a fault.' : '',
      'Fewer than 7 usable days never produce a diagnosis.',
    ],
    inputs: [
      ...(kwp.trim() ? [{ label: 'System size', value: `${kwp} kWp`, source: 'entered' as const }] : []),
      ...(parish ? [{ label: 'Parish', value: PARISHES.find((p) => p.id === parish)?.name ?? parish, source: 'entered' as const }] : []),
      { label: 'Panel angle', value: `${tilt}° facing ${aspectText(aspect)}`, source: tilt === '15' && aspect === 0 ? ('assumed' as const) : ('entered' as const) },
      ...(age.trim() ? [{ label: 'System age', value: `${age} years`, source: 'entered' as const }] : []),
      { label: 'Daily readings', value: `${usedDays} day${usedDays === 1 ? '' : 's'} (${source === 'csv' ? 'from your export file' : source === 'shot' ? 'read from your screenshot, checked by you' : 'typed by you'})${excluded.length ? `, ${excluded.length} left out by you` : ''}`, source: 'entered' as const },
      ...(zeroExport ? [{ label: 'Zero export', value: 'yes', source: 'entered' as const }] : []),
      ...(batteryFull ? [{ label: 'Battery often full', value: 'yes', source: 'entered' as const }] : []),
    ],
    sources: [typical.attribution ? { name: 'Typical output for your parish', publisher: typical.attribution } : null, sun ? { name: 'Day-by-day sunlight for your parish', publisher: sun.attribution } : null],
    assumptions: result?.ok ? result.assumptions.map((a) => a.description) : [],
  })

  async function readShot(f: File) {
    if (f.size > 3_000_000) return setShot({ state: 'error', msg: 'That image is over 3 MB — crop it to the chart.' })
    setShot({ state: 'reading' })
    const data = await new Promise<string>((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result).split(',')[1] ?? '')
      r.onerror = () => rej(new Error('read'))
      r.readAsDataURL(f)
    }).catch(() => '')
    const res = await fetch('/api/solar/production/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaType: f.type, data }) }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (!res?.ok) return setShot({ state: 'error', msg: j?.error ?? 'Couldn’t read that screenshot.' })
    setShot({ state: 'idle', reading: j.reading })
  }

  const v = result?.ok ? result.value : null
  const tone = v ? TONE[v.verdict] : null
  const Icon = tone === 'good' ? CircleCheck : tone === 'bad' ? CircleX : tone === 'warn' ? TriangleAlert : Info

  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(0,1fr)' }} data-testid="production-health">
      <section style={card} aria-labelledby="ph-data">
        <h2 id="ph-data" style={h2}>1. What your panels made</h2>
        <div className="ke-hc-tabs" role="tablist" aria-label="How to add production">
          <Glide />
          {(
            [
              ['shot', 'Screenshot', ImageIcon],
              ['csv', 'Export file', Upload],
              ['type', 'Type the days', Keyboard],
            ] as const
          ).map(([id, t, I]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} onClick={() => setSource(id)} data-testid={`ph-src-${id}`}>
              <I size={15} aria-hidden /> {t}
            </button>
          ))}
        </div>

        {source === 'csv' && (
          <div style={{ display: 'grid', gap: 10, marginTop: 12, gridTemplateColumns: 'minmax(0,1fr)' }}>
            <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>Most inverter apps and portals export daily production (often under History, Report or Statistics → Export). The file stays in your browser.</p>
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              aria-label="Production CSV file"
              style={{ maxWidth: '100%' }}
              data-testid="ph-csv"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                if (f.size > 5_000_000) return
                setCols({})
                setCumulative(false)
                setExcluded([])
                setTable(splitCsv(await f.text()))
              }}
            />
            {table && csv && (
              <>
                <div className="ke-hc-grid" style={{ marginTop: 0 }}>
                  <div>
                    <label htmlFor="ph-dc" style={label}>Date column</label>
                    <select id="ph-dc" style={input} value={csv.dateCol} onChange={(e) => setCols((c) => ({ ...c, dateCol: Number(e.target.value) }))}>
                      {table.headers.map((h, i) => (
                        <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ph-kc" style={label}>Solar production column ({csv.unit})</label>
                    <select id="ph-kc" style={input} value={csv.kwhCol} onChange={(e) => setCols((c) => ({ ...c, kwhCol: Number(e.target.value) }))}>
                      {table.headers.map((h, i) => (
                        <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <label className="ke-hc-check" style={{ marginTop: 0 }}>
                  <input type="checkbox" checked={cumulative} onChange={(e) => setCumulative(e.target.checked)} /> These are running totals (lifetime yield), not daily figures
                </label>
                {csv.warnings.map((w) => (
                  <p key={w} style={{ ...muted, margin: 0, fontSize: 13 }} role="status">⚠ {w}</p>
                ))}
              </>
            )}
          </div>
        )}

        {source === 'shot' && (
          <div style={{ display: 'grid', gap: 10, marginTop: 12, gridTemplateColumns: 'minmax(0,1fr)' }}>
            <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>
              A screenshot of the app’s <b>daily</b> production view (one bar or row per day, with values shown). It’s sent to our reading service (Anthropic) to be read, not stored — check the values below before relying on them.
            </p>
            <label className="ke-ph-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f?.type.startsWith('image/')) readShot(f) }}>
              <ImageIcon size={26} aria-hidden />
              <strong>Choose a screenshot of your inverter app</strong>
              <span>The daily view, with a week or more showing</span>
              <input type="file" className="ke-ph-file" accept="image/png,image/jpeg,image/webp" aria-label="Production screenshot" onChange={(e) => e.target.files?.[0] && readShot(e.target.files[0])} />
            </label>
            {shot.state === 'reading' && <p role="status" style={muted}>Reading the screenshot…</p>}
            {shot.state === 'error' && <p role="alert" style={{ ...muted, color: 'var(--ke-danger-text)' }}>{shot.msg}</p>}
            {shot.reading && (
              <>
                {!shot.reading.month && (
                  <div>
                    <label htmlFor="ph-sm" style={label}>Which month are these days? (the screenshot didn’t show it)</label>
                    <input id="ph-sm" type="month" style={input} value={shotMonth} onChange={(e) => setShotMonth(e.target.value)} />
                  </div>
                )}
                {shot.reading.notes && <p style={{ ...muted, margin: 0, fontSize: 13 }}>Note from the reader: {shot.reading.notes}</p>}
                {fromShot && fromShot.unresolved > 0 && <p style={{ ...muted, margin: 0, fontSize: 13 }}>{fromShot.unresolved} value{fromShot.unresolved === 1 ? '' : 's'} without a date — choose the month above.</p>}
                {shot.reading.days.some((d) => d.confidence === 'low') && <p style={{ ...muted, margin: 0, fontSize: 13 }}>Some values were hard to read — check them against the app.</p>}
              </>
            )}
          </div>
        )}

        {source === 'type' && (
          <div style={{ display: 'grid', gap: 10, marginTop: 12, gridTemplateColumns: 'minmax(0,1fr)' }}>
            <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>One line per day as “date, kWh” — or pick the first day and list the kWh for each day in order.</p>
            <div>
              <label htmlFor="ph-start" style={label}>First day (if you list numbers only)</label>
              <input id="ph-start" type="date" style={input} value={typedStart} onChange={(e) => setTypedStart(e.target.value)} />
            </div>
            <textarea aria-label="Daily kWh" data-testid="ph-typed" style={{ ...input, minHeight: 110, fontFamily: 'var(--font-mono)' }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={'2026-12-01, 14.2\n2026-12-02, 15.0\n… or: 14.2 15.0 13.8 …'} />
          </div>
        )}

        {readings.length > 0 && (
          <details style={{ marginTop: 12 }} data-testid="ph-readings">
            <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>
              {readings.length} day{readings.length === 1 ? '' : 's'}: {readings[0].date} to {readings[readings.length - 1].date} — check them, and tick days the system was off
            </summary>
            <div style={{ maxHeight: 260, overflow: 'auto', marginTop: 8 }}>
              <table className="ke-hc-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">kWh</th>
                    <th scope="col">Known off (outage, maintenance)</th>
                  </tr>
                </thead>
                <tbody>
                  {readings.map((r) => (
                    <tr key={r.date}>
                      <td>{r.date}</td>
                      <td>{fmt(r.kwh, 1)}</td>
                      <td>
                        <input type="checkbox" aria-label={`System off on ${r.date}`} checked={excluded.includes(r.date)} onChange={(e) => setExcluded((x) => (e.target.checked ? [...x, r.date] : x.filter((d) => d !== r.date)))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>

      <section style={card} aria-labelledby="ph-sys">
        <h2 id="ph-sys" style={h2}>2. Your system</h2>
        <div className="ke-hc-grid">
          <div>
            <label htmlFor="ph-kwp" style={label}>System size (kWp)</label>
            <input id="ph-kwp" style={input} inputMode="decimal" value={kwp} onChange={(e) => setKwp(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 3.3" />
          </div>
          <div>
            <label htmlFor="ph-parish" style={label}>Parish (for sun data)</label>
            <select id="ph-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
              <option value="">Choose…</option>
              {PARISHES.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ph-tilt" style={label}>Panel tilt (°)</label>
            <input id="ph-tilt" style={input} inputMode="numeric" value={tilt} onChange={(e) => setTilt(e.target.value.replace(/[^\d.]/g, ''))} />
          </div>
          <div>
            <label htmlFor="ph-aspect" style={label}>Panels face</label>
            <select id="ph-aspect" style={input} value={aspect} onChange={(e) => setAspect(Number(e.target.value))}>
              {FACINGS.map((f) => (
                <option key={f.label} value={f.aspect}>{f.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ph-age" style={label}>Age of the panels (years)</label>
            <input id="ph-age" style={input} inputMode="decimal" value={age} onChange={(e) => setAge(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" />
          </div>
        </div>
        <label className="ke-hc-check">
          <input type="checkbox" checked={zeroExport} onChange={(e) => setZeroExport(e.target.checked)} /> My system can’t sell power to JPS (zero export or export-limited)
        </label>
        <label className="ke-hc-check">
          <input type="checkbox" checked={batteryFull} onChange={(e) => setBatteryFull(e.target.checked)} /> The battery is often full by early afternoon
        </label>
        {sunFailed && <p role="status" style={{ ...muted, margin: '10px 0 0', fontSize: 13.5 }}>Day-by-day sunlight didn’t load, so days are compared with the long-term average, not their own weather.</p>}
        {typical.state === 'error' && (
          <div style={{ marginTop: 10 }}>
            <LoadNotice status={typical.kind === 'offline' ? 'offline' : 'failed'} failure={typical.kind} message={typical.msg} what="typical sun data for your parish" then="Your readings can’t be compared until it loads." onRetry={() => setTypicalAttempt((a) => a + 1)} testId="ph-typical-state" />
          </div>
        )}
      </section>

      {!kwp.trim() || !parish ? (
        <p style={{ ...muted, margin: 0 }}>Enter the system size and parish, then add at least a week of daily production.</p>
      ) : typical.state === 'loading' ? (
        <p role="status" style={muted}>Getting typical sun data for {PARISHES.find((p) => p.id === parish)?.name}…</p>
      ) : result && !result.ok ? (
        <p role="alert" style={{ ...muted, color: 'var(--ke-danger-text)', margin: 0 }}>{result.message}</p>
      ) : v ? (
        <section className={`ke-hc-result ke-hc-${tone}`} aria-live="polite" data-testid="ph-result" data-verdict={v.verdict}>
          <Icon size={22} aria-hidden />
          <div style={{ display: 'grid', gap: 10, minWidth: 0, flex: 1 }}>
            <strong>{v.headline}</strong>
            <p style={{ margin: 0 }}>
              {v.deviationPct != null && (
                <>
                  Over the last {v.windows[1].status !== 'not_enough' ? '30' : '7'} days it made <b>{fmt(Math.abs(v.deviationPct), 0)}% {v.deviationPct < 0 ? 'less' : 'more'}</b> than typical for {PARISHES.find((p) => p.id === parish)?.name} at this time of year.{' '}
                </>
              )}
              {v.next}
            </p>
            {v.verdict !== 'insufficient' && (
              <div style={{ overflowX: 'auto' }}>
                <table className="ke-hc-table" data-testid="ph-windows">
                  <thead>
                    <tr>
                      <th scope="col">Period</th>
                      <th scope="col">Days used</th>
                      <th scope="col">Made</th>
                      <th scope="col">Expected range</th>
                      <th scope="col">vs typical</th>
                      <th scope="col">Performance ratio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.windows.map((w) => (
                      <tr key={w.days} data-status={w.status}>
                        <th scope="row">Last {w.days} days</th>
                        <td>{w.usableDays}</td>
                        <td>{w.status === 'not_enough' ? '—' : `${fmt(w.actualKwh, 0)} kWh`}</td>
                        <td>{w.status === 'not_enough' ? 'Not enough days' : `${fmt(w.range.low, 0)}–${fmt(w.range.high, 0)} kWh`}</td>
                        <td>{w.status === 'not_enough' || w.index == null ? '—' : `${w.index >= 1 ? '+' : ''}${fmt((w.index - 1) * 100, 0)}% (${w.status === 'within' ? 'in range' : w.status})`}</td>
                        <td>{w.status === 'not_enough' || w.pr == null ? '—' : w.pr.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {v.monthly.length > 1 && (
              <p style={{ margin: 0, fontSize: 13.5 }} data-testid="ph-monthly">
                Month by month vs typical: {v.monthly.map((m) => `${m.month} ${m.index >= 1 ? '+' : ''}${fmt((m.index - 1) * 100, 0)}%`).join(' · ')}
              </p>
            )}
            {v.explanations.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, display: 'grid', gap: 4 }}>
                {v.explanations.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
            <p style={{ margin: 0, fontSize: 14 }} data-testid="ph-inspect">
              <b>Inspection:</b> {INSPECT[v.inspect]}.{' '}
              {v.inspect !== 'no' && (
                <Link href="/contact" style={{ color: 'var(--ke-accent-text)' }}>
                  Book a check →
                </Link>
              )}
            </p>
            <CalcReliability r={workingsReliability(healthWorkings, 0)} /><CalcWorkings w={healthWorkings} testId="ph-workings" />
          </div>
        </section>
      ) : null}
    </div>
  )
}
