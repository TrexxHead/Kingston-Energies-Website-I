'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus, Trash2 } from 'lucide-react'
import { card, label, input, muted, h2, fmt, StatusTag, BasisChip } from '@/app/my-energy/_components/ui'
import { useProfileSnapshot } from '@/lib/energy/useEnergyProfile'
import { vehicleBackup } from '@/lib/energy/engine/ev'
import { evaluateScenario } from '@/lib/energy/engine/scenario'
import { primaryVehicle, vehicleName } from '@/lib/vehicles/vehicle'
import { scenarioDevices, type EnergyProfile } from '@/lib/energy/profileSchema'
import { backupEstimate, quickDevices, type QuickLoad } from '@/lib/storm/backup'
import { PACK_KEYS, type BackupSummary } from '@/lib/storm/pack'
import type { CapacityBasis, ScenarioDevice } from '@/lib/energy/engine'
import { CalcLayout, CalcInputs, CalcAdvanced, CalcResult, CalcReliability, CalcWarnings, CalcWorkings, CalcNextSteps, CalcActions } from '@/components/calc/CalcKit'
import { buildWorkings } from '@/lib/energy/workings'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'
import { OUTAGE_SCENARIOS, PRIORITIES, PRIORITY_LABEL, PRIORITY_HINT, looksMedical, outageChecks, priorityPlan, suggestPriority, type Priority } from '@/lib/energy/engine/outage'
import Glide from '@/components/motion/Glide'

/**
 * "How long will my backup last?" — the visitor's own devices (from My
 * Energy, or typed in here) against a battery's label figures. Devices
 * without a wattage stay listed but out of the totals.
 */

const KEY = 'ke-storm-ready-backup-v1'
const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/,/g, '')))
const newRow = (): QuickLoad & { w: string; h: string; st?: string } => ({ id: Math.random().toString(36).slice(2, 10), name: '', watts: null, hoursPerDay: null, quantity: 1, motor: false, w: '', h: '', st: '' })
type Row = ReturnType<typeof newRow>

function hoursText(h: number): string {
  if (h >= 48) return `${fmt(h / 24, 1)} days`
  return `${fmt(h, h < 10 ? 1 : 0)} h`
}

export default function BackupRuntime() {
  const [profile, setProfile] = useState<EnergyProfile | null>(null)
  const [source, setSource] = useState<string>('quick')
  const [rows, setRows] = useState<Row[]>([{ ...newRow(), name: 'Fridge', motor: true }, { ...newRow(), name: 'Lights' }, { ...newRow(), name: 'Phone charging' }])
  const [cap, setCap] = useState('')
  const [basis, setBasis] = useState<CapacityBasis>('nominal')
  const [path, setPath] = useState<'ac' | 'dc'>('ac')
  const [cont, setCont] = useState('')
  const [surge, setSurge] = useState('')
  const [reserve, setReserve] = useState('10')
  // The outage being planned for (audit §18.2): a preset or a custom length.
  const [outageId, setOutageId] = useState<string>('evening')
  const [customH, setCustomH] = useState('')
  const [customUnit, setCustomUnit] = useState<'hours' | 'days'>('hours')
  // The visitor's own priorities by device; unset devices show a suggestion from the name.
  const [prio, setPrio] = useState<Record<string, Priority>>({})
  const [medical, setMedical] = useState(false)
  // Arriving from a product page ("Calculate how long this will power my home"):
  // the product's VERIFIED figures replace whatever battery was typed here before.
  const [prefilled, setPrefilled] = useState<{ product: string; missing: string[] } | null>(null)

  // The shared profile (this browser, or the account when signed in).
  const { profile: snapshot } = useProfileSnapshot()
  useEffect(() => {
    if (!snapshot) return
    setProfile(snapshot)
    // Prefer a storm scenario the visitor already built in My Energy.
    for (const prop of snapshot.properties) {
      const s = prop.scenarios.find((x) => x.kind === 'storm') ?? null
      if (s) {
        setSource(`${prop.clientId}:${s.clientId}`)
        break
      }
    }
  }, [snapshot])
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (saved && Array.isArray(saved.rows)) {
        setRows(saved.rows)
        setCap(saved.cap ?? '')
        setBasis(saved.basis ?? 'nominal')
        setPath(saved.path ?? 'ac')
        setCont(saved.cont ?? '')
        setSurge(saved.surge ?? '')
        setReserve(saved.reserve ?? '10')
        if (typeof saved.outageId === 'string') setOutageId(saved.outageId)
        setCustomH(saved.customH ?? '')
        setCustomUnit(saved.customUnit === 'days' ? 'days' : 'hours')
        if (saved.prio && typeof saved.prio === 'object') setPrio(saved.prio)
        setMedical(!!saved.medical)
      }
    } catch {
      /* storage unavailable */
    }
    const q = new URLSearchParams(window.location.search)
    const product = q.get('product')
    if (product) {
      const pos = (k: string) => { const v = Number(q.get(k)); return Number.isFinite(v) && v > 0 ? String(v) : '' }
      const b = q.get('basis')
      setCap(pos('wh'))
      setBasis(b === 'usable_dc' || b === 'delivered_ac_measured' ? b : 'nominal')
      setCont(pos('cont'))
      setSurge(pos('surge'))
      setPath('ac')
      const missing = [!pos('wh') && 'capacity (Wh)', !pos('cont') && 'continuous output', !pos('surge') && 'surge output'].filter(Boolean) as string[]
      setPrefilled({ product: product.slice(0, 80), missing })
    }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ rows, cap, basis, path, cont, surge, reserve, outageId, customH, customUnit, prio, medical }))
    } catch {
      /* ignore */
    }
  }, [rows, cap, basis, path, cont, surge, reserve, outageId, customH, customUnit, prio, medical])

  const scenarios = useMemo(() => (profile?.properties ?? []).flatMap((p) => p.scenarios.map((s) => ({ key: `${p.clientId}:${s.clientId}`, label: `${p.name} — ${s.name}`, prop: p, s }))), [profile])

  const devices: ScenarioDevice[] = useMemo(() => {
    if (source !== 'quick') {
      const sc = scenarios.find((x) => x.key === source)
      if (sc) return scenarioDevices(sc.prop, sc.s)
    }
    return quickDevices(rows.map((r) => ({ ...r, watts: num(r.w), hoursPerDay: num(r.h), startupWatts: r.motor ? num(r.st ?? '') : null })))
  }, [source, scenarios, rows])

  const result = useMemo(
    () =>
      backupEstimate(devices, {
        capacityWh: num(cap) ?? 0,
        capacityBasis: basis,
        outputPath: path,
        continuousWatts: num(cont) ?? undefined,
        surgeWatts: num(surge) ?? undefined,
        reserveFraction: Math.min(90, Math.max(0, num(reserve) ?? 0)) / 100,
      }),
    [devices, cap, basis, path, cont, surge, reserve],
  )

  const outageHours = outageId === 'custom' ? (num(customH) ?? 0) * (customUnit === 'days' ? 24 : 1) : (OUTAGE_SCENARIOS.find((o) => o.id === outageId)?.hours ?? 0)
  const outageName = !(outageHours > 0) ? 'your outage' : outageId === 'evening' ? `an evening outage (about ${outageHours} hours)` : `an outage of ${outageHours >= 48 ? `${fmt(outageHours / 24, outageHours % 24 ? 1 : 0)} days` : `${fmt(outageHours, outageHours % 1 ? 1 : 0)} hours`}`
  const priorityOf = (id: string, name: string): Priority => prio[id] ?? suggestPriority(name)
  const checks = useMemo(() => {
    if (!result.ok) return null
    return outageChecks({
      devices,
      totals: result.value.totals,
      deliverableWh: result.value.runtime.deliverableWh,
      reserveFraction: Math.min(90, Math.max(0, num(reserve) ?? 0)) / 100,
      hours: outageHours,
      continuous: result.value.continuous,
      surge: result.value.surge,
      continuousWatts: num(cont) ?? undefined,
    })
  }, [result, devices, reserve, outageHours, cont])
  const plan = useMemo(() => {
    if (!result.ok || !(outageHours > 0)) return []
    const map = Object.fromEntries(result.value.totals.devices.map((d) => [d.deviceId, priorityOf(d.deviceId, d.name)]))
    return priorityPlan(result.value.totals, map, outageHours, result.value.runtime.deliverableWh, checks?.tooBig ?? [])
  }, [result, outageHours, prio, checks]) // eslint-disable-line react-hooks/exhaustive-deps
  const medicalNamed = devices.some((d) => looksMedical(d.name))
  // "Enough energy, but it can't run them" must be impossible to miss (audit §18.1).
  const energyButNoPower = !!checks && (checks.energy.status === 'pass' || checks.energy.status === 'marginal') && [checks.running.status, checks.motor.status, checks.schedule.status].includes('fail')

  // Keep a summary of the latest result for the offline preparedness pack (audit §18.3).
  useEffect(() => {
    const t = setTimeout(() => {
      const totals = result.ok ? result.value.totals : null
      const summary: BackupSummary = {
        savedAt: new Date().toISOString(),
        outage: outageName,
        runtime: result.ok ? `${hoursText(result.value.hours.low)} – ${hoursText(result.value.hours.high)} (most likely about ${hoursText(result.value.hours.base)})` : null,
        battery: num(cap) ? `${num(cap)} Wh (${basis === 'nominal' ? 'printed capacity' : basis === 'usable_dc' ? 'maker’s usable capacity' : 'measured at the outlet'})${num(cont) ? `, ${num(cont)} W output` : ''}${num(surge) ? `, ${num(surge)} W surge` : ''}, ${num(reserve) ?? 0}% kept in reserve` : null,
        checks: checks
          ? [
              ['Enough stored energy?', checks.energy],
              ['Can it run everything that’s on together?', checks.running],
              ['Can it start the motors?', checks.motor],
              ['Is the reserve left alone?', checks.reserve],
              ['Can you use things when you planned?', checks.schedule],
            ].map(([q, c]) => ({ question: q as string, status: (c as { status: string }).status, detail: (c as { detail: string }).detail }))
          : [],
        plan: plan.map((t) => ({ priority: t.priority, devices: t.devices, neededWh: t.neededWh.base, cumulativeWh: t.cumulativeWh.base, fits: t.fits === 'yes' ? 'Yes' : t.fits === 'tight' ? 'Only just' : 'No', blocked: t.blocked })),
        devices:
          source === 'quick'
            ? rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), watts: num(r.w), hoursPerDay: num(r.h), quantity: r.quantity, motor: r.motor }))
            : (totals?.devices ?? []).map((d) => ({ name: d.name, watts: d.runningWatts, hoursPerDay: null, quantity: 1, motor: false })),
      }
      try {
        localStorage.setItem(PACK_KEYS.summary, JSON.stringify(summary))
      } catch {
        /* storage off */
      }
    }, 400)
    return () => clearTimeout(t)
  }, [result, checks, plan, outageName, cap, basis, cont, surge, reserve, rows, source])

  // "How this was worked out" (audit §24.2).
  const fromScenario = source !== 'quick' ? scenarios.find((x) => x.key === source) : undefined
  const BASIS_TEXT: Record<CapacityBasis, string> = { nominal: 'printed capacity', usable_dc: 'maker’s usable capacity', delivered_ac_measured: 'measured at the outlet' }
  const workingsInputs: SourcedInput[] = [
    ...(fromScenario
      ? [{ label: 'Devices', value: `from “${fromScenario.label}” in My Energy (${devices.length})`, source: 'entered' as const }]
      : rows
          .filter((r) => r.name.trim())
          .map((r) => ({ label: r.name.trim(), value: `${r.quantity > 1 ? `${r.quantity} × ` : ''}${r.w ? `${r.w} W` : 'watts not given'}${r.h ? `, ${r.h} h a day` : ''}${r.motor ? ', motor' : ''}`, source: 'entered' as const }))),
    ...(num(cap) ? [{ label: 'Battery capacity', value: `${cap} Wh (${BASIS_TEXT[basis]})`, source: 'entered' as const }] : []),
    { label: 'Output', value: path === 'ac' ? 'AC sockets (through the inverter)' : 'DC / USB', source: 'entered' as const },
    ...(num(cont) ? [{ label: 'Continuous output', value: `${cont} W`, source: 'entered' as const }] : []),
    ...(num(surge) ? [{ label: 'Surge output', value: `${surge} W`, source: 'entered' as const }] : []),
    { label: 'Reserve kept back', value: `${num(reserve) ?? 0}%`, source: reserve === '10' ? ('assumed' as const) : ('entered' as const) },
    ...(outageHours > 0 ? [{ label: 'Outage length', value: hoursText(outageHours), source: 'entered' as const }] : []),
  ]
  const workings = buildWorkings({
    method: [
      'Energy needed = each device’s watts × hours a day × quantity, added up. Devices without watts and hours are listed but not counted.',
      basis === 'nominal'
        ? 'Usable energy = printed capacity × the share the battery lets you draw' + (path === 'ac' ? ' × inverter efficiency (DC to household AC).' : '.')
        : basis === 'usable_dc'
          ? 'Usable energy = the maker’s usable capacity' + (path === 'ac' ? ' × inverter efficiency (DC to household AC).' : '.')
          : 'Usable energy = the capacity measured at the outlet (losses already included).',
      'Energy you can use = usable energy minus the reserve you keep back.',
      'Runtime = energy you can use ÷ the average power drawn, given as a low–high range from the assumed efficiencies.',
      'Energy and power are checked separately: the continuous output must carry everything on at once, and the surge output must start motors.',
      outageHours > 0 ? 'The priority plan adds devices tier by tier — Critical, then High, Moderate and Optional — and shows where the stored energy runs out.' : '',
    ],
    inputs: workingsInputs,
    assumptions: result.ok ? result.assumptions.map((a) => `${a.description}${a.value != null ? ` (${a.value})` : ''}`) : [],
  })

  // My Garage: a car with vehicle-to-load can run these devices too.
  const car = primaryVehicle((profile?.vehicles ?? []).filter((v) => v.specs.v2lKw && v.specs.batteryKwh))
  const [carCharge, setCarCharge] = useState('80')
  const [carKeep, setCarKeep] = useState('30')
  // Loads alone (no power station needed) for the car's runtime.
  const loads = useMemo(() => evaluateScenario(devices), [devices])
  const carRun = useMemo(
    () =>
      car && loads.ok && loads.value.averageWatts.base > 0
        ? vehicleBackup({ batteryKwh: car.specs.batteryKwh!.value, v2lKw: car.specs.v2lKw!.value, chargePct: Math.min(100, num(carCharge) ?? 0), keepForDrivingPct: Math.min(90, num(carKeep) ?? 0), loadW: loads.value.averageWatts.base })
        : null,
    [car, loads, carCharge, carKeep],
  )
  const carPeakOver = !!car && loads.ok && loads.value.simultaneousWatts > car.specs.v2lKw!.value * 1000

  const setRow = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const digits = (v: string) => v.replace(/[^\d.,]/g, '')

  return (
    <section id="backup-runtime" style={{ ...card, display: 'grid', gap: 16, scrollMarginTop: 90 }} aria-labelledby="br-title">
      <div>
        <h2 id="br-title" style={h2}>How long will my backup last?</h2>
        <p style={{ ...muted, margin: '6px 0 0' }}>Use the numbers on your devices’ labels and on your battery or power station. Anything you don’t know stays out of the result — we won’t fill it in.</p>
        {prefilled && (
          <p data-testid="br-prefilled" role="status" style={{ margin: '10px 0 0', padding: '10px 12px', borderRadius: 10, background: 'rgba(95,184,74,.12)', fontSize: 13.5, lineHeight: 1.5 }}>
            {prefilled.missing.length === 3 ? (
              <>Checking the <strong>{prefilled.product}</strong>? We haven’t verified its capacity or output figures yet, so nothing is filled in — enter them from its label, or ask us for them.</>
            ) : (
              <>
                Filled in from the <strong>{prefilled.product}</strong>’s verified specifications.
                {prefilled.missing.length > 0 && <> Its {prefilled.missing.join(' and ')} {prefilled.missing.length > 1 ? 'aren’t' : 'isn’t'} confirmed yet — enter {prefilled.missing.length > 1 ? 'them' : 'it'} from the label if you have one.</>}
              </>
            )}
            {' '}Your devices come from My Energy when you’ve saved them there.
          </p>
        )}
      </div>

      <CalcLayout
        inputs={
          <>
            <CalcInputs title="What you want to keep running" id="br-devices">
              {scenarios.length > 0 && (
                <div>
                  <label htmlFor="br-src" style={label}>Devices from</label>
                  <select id="br-src" style={input} value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="quick">A quick list (below)</option>
                    {scenarios.map((s) => (
                      <option key={s.key} value={s.key}>
                        My Energy: {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {source === 'quick' ? (
                <>
                  <div className="ke-sr-rows" role="table" aria-label="Devices">
                    <div className="ke-sr-row ke-sr-row--head" role="row">
                      <span role="columnheader">Device</span>
                      <span role="columnheader">Watts</span>
                      <span role="columnheader">Hours / day</span>
                      <span role="columnheader">Qty</span>
                      <span role="columnheader">
                        <span className="sr-only">Remove</span>
                      </span>
                    </div>
                    {rows.map((r) => (
                      <div key={r.id} className="ke-sr-row" role="row">
                        <span role="cell"><input aria-label="Device name" style={input} value={r.name} onChange={(e) => setRow(r.id, { name: e.target.value.slice(0, 60) })} placeholder="e.g. Fan" /></span>
                        <span role="cell"><input aria-label={`${r.name || 'Device'} watts`} style={input} inputMode="decimal" value={r.w} onChange={(e) => setRow(r.id, { w: digits(e.target.value) })} placeholder="label" /></span>
                        <span role="cell"><input aria-label={`${r.name || 'Device'} hours per day`} style={input} inputMode="decimal" value={r.h} onChange={(e) => setRow(r.id, { h: digits(e.target.value) })} placeholder="h" /></span>
                        <span role="cell"><input aria-label={`${r.name || 'Device'} quantity`} style={input} inputMode="numeric" value={String(r.quantity)} onChange={(e) => setRow(r.id, { quantity: Math.min(50, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></span>
                        <span role="cell">
                          <button type="button" className="ke-sr-icon" aria-label={`Remove ${r.name || 'device'}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                            <Trash2 size={15} aria-hidden />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" className="ke-sr-link" onClick={() => setRows((rs) => (rs.length < 20 ? [...rs, newRow()] : rs))}>
                      <Plus size={14} aria-hidden /> Add a device
                    </button>
                    <span style={{ ...muted, fontSize: 12.5 }}>
                      For fridges and freezers, hours/day is how long the compressor runs — often about half the day. <Link href="/my-energy" className="ke-sr-link">My Energy</Link> models them more precisely.
                    </span>
                  </div>
                  <div role="group" aria-label="Devices with a motor" style={{ ...muted, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span>Has a motor (fridge, pump, AC):</span>
                    {rows.filter((r) => r.name.trim()).map((r) => (
                      <span key={r.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                        <input type="checkbox" checked={r.motor} onChange={(e) => setRow(r.id, { motor: e.target.checked })} aria-label={`${r.name} has a motor`} /> {r.name}
                      </span>
                    ))}
                  </div>
                  {rows.some((r) => r.motor && r.name.trim()) && (
                    <div role="group" aria-label="Start-up watts" style={{ ...muted, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 13.5 }}>
                      <span>Start-up watts, if the label or manual gives it (sometimes listed as LRA — amps × your voltage gives a rough figure):</span>
                      {rows.filter((r) => r.motor && r.name.trim()).map((r) => (
                        <span key={r.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          {r.name}
                          <input aria-label={`${r.name} start-up watts`} className="ke-sr-mini" style={{ width: 64 }} inputMode="numeric" placeholder="W" value={r.st ?? ''} onChange={(e) => setRow(r.id, { st: digits(e.target.value) })} />
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p style={{ ...muted, margin: 0 }}>
                  Using {devices.length} device{devices.length === 1 ? '' : 's'} from your My Energy scenario. <Link href="/my-energy" className="ke-sr-link">Edit in My Energy</Link>
                </p>
              )}
            </CalcInputs>
            <CalcInputs title="Your battery or power station" id="br-battery" eyebrow="Your equipment">
              <div>
                <label htmlFor="br-cap" style={label}>Capacity (Wh)</label>
                <input id="br-cap" style={input} inputMode="decimal" placeholder="On the label, e.g. 1,024 Wh" value={cap} onChange={(e) => setCap(digits(e.target.value))} />
              </div>
              <div>
                <label htmlFor="br-basis" style={label}>What that figure is</label>
                <select id="br-basis" style={input} value={basis} onChange={(e) => setBasis(e.target.value as CapacityBasis)}>
                  <option value="nominal">The capacity printed on the box (usual)</option>
                  <option value="usable_dc">The maker’s “usable” capacity</option>
                  <option value="delivered_ac_measured">What I measured at the AC outlet</option>
                </select>
              </div>
              <div>
                <span style={label}>Devices plug into</span>
                <div style={{ display: 'flex', gap: 14 }}>
                  {(['ac', 'dc'] as const).map((p) => (
                    <label key={p} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--ke-dark-text)', fontSize: 14 }}>
                      <input type="radio" name="br-path" checked={path === p} onChange={() => setPath(p)} /> {p === 'ac' ? 'The AC sockets' : 'USB / 12 V (DC)'}
                    </label>
                  ))}
                </div>
              </div>
              <div className="ke-sr-pair">
                <div>
                  <label htmlFor="br-cont" style={label}>Rated output (W)</label>
                  <input id="br-cont" style={input} inputMode="decimal" placeholder="Optional" value={cont} onChange={(e) => setCont(digits(e.target.value))} />
                </div>
                <div>
                  <label htmlFor="br-surge" style={label}>Surge / peak (W)</label>
                  <input id="br-surge" style={input} inputMode="decimal" placeholder="Optional" value={surge} onChange={(e) => setSurge(digits(e.target.value))} />
                </div>
              </div>
              <CalcAdvanced summary="More options">
                <div>
                  <label htmlFor="br-res" style={label}>Keep in reserve (%)</label>
                  <input id="br-res" style={input} inputMode="numeric" value={reserve} onChange={(e) => setReserve(e.target.value.replace(/\D/g, '').slice(0, 2))} />
                  <small style={muted}>Many batteries last longer if you don’t run them flat. 10% is assumed until you change it.</small>
                </div>
              </CalcAdvanced>
            </CalcInputs>
            <CalcInputs title="The outage you’re planning for" id="br-outage-title" eyebrow="Your plan">
              <div style={{ display: 'grid', gap: 8 }} data-testid="br-outage">
                <div className="ke-sr-chips" role="radiogroup" aria-label="Outage length">
                  <Glide />
                  {[...OUTAGE_SCENARIOS, { id: 'custom', label: 'Custom', hours: 0 }].map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={outageId === o.id} data-testid={`br-out-${o.id}`} onClick={() => setOutageId(o.id)}>
                      {o.label}
                      {'note' in o && o.note ? <small> · {o.note}</small> : null}
                    </button>
                  ))}
                </div>
                {outageId === 'custom' && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label htmlFor="br-custom" style={{ ...muted, fontSize: 14 }}>Lasting</label>
                    <input id="br-custom" className="ke-sr-mini" style={{ width: 70 }} inputMode="decimal" value={customH} onChange={(e) => setCustomH(digits(e.target.value).slice(0, 5))} />
                    <select aria-label="Unit" style={{ ...input, width: 'auto' }} value={customUnit} onChange={(e) => setCustomUnit(e.target.value === 'days' ? 'days' : 'hours')}>
                      <option value="hours">hours</option>
                      <option value="days">days</option>
                    </select>
                  </div>
                )}
              </div>
            </CalcInputs>
          </>
        }
        results={
          <>
            <CalcResult title="How long it lasts" testId="br-result">
              {!result.ok ? (
                <p style={{ ...muted, margin: 0 }}>{result.message}</p>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(30px,5vw,44px)', color: 'var(--ke-ink-strong)', letterSpacing: '-.02em' }}>
                      {hoursText(result.value.hours.low)} – {hoursText(result.value.hours.high)}
                    </span>
                    <span style={{ ...muted }}>most likely about {hoursText(result.value.hours.base)}</span>
                    <BasisChip basis={result.basis} />
                  </div>
                  <p style={{ ...muted, margin: 0 }}>
                    Average draw {fmt(result.value.totals.averageWatts.base, 0)} W ({fmt(result.value.totals.kwhPerDay.base, 2)} kWh a day) from about {fmt(result.value.runtime.deliverableWh.base, 0)} Wh you can actually use.
                  </p>
                  {checks && (
                    <>
                      {energyButNoPower && (
                        <p className="ke-sr-alert" role="alert" data-testid="br-energy-not-power">
                          <strong>Enough stored energy — but it can’t run everything.</strong> A battery can hold the energy for a device and still not be able to power or start it. Fix the output problem below first: a bigger inverter or power station, or running fewer things at once.
                        </p>
                      )}
                      <h3 className="ke-sr-h3" style={{ marginTop: 4 }}>For {outageName}</h3>
                      <ol className="ke-sr-five" data-testid="br-checks">
                        {(
                          [
                            ['energy', 'Enough stored energy?', checks.energy],
                            ['running', 'Can it run everything that’s on together?', { ...checks.running, detail: checks.running.detail + (checks.running.status === 'unknown' ? ' Enter the rated output to check.' : '') }],
                            ['motor', 'Can it start the motors?', checks.motor],
                            ['reserve', 'Is the reserve left alone?', checks.reserve],
                            ['schedule', 'Can you use things when you planned?', checks.schedule],
                          ] as const
                        ).map(([id, q, c]) => (
                          <li key={id} data-testid={`br-check-${id}`} data-status={c.status}>
                            <span className="ke-sr-check-label">{q}</span>
                            <StatusTag status={c.status} />
                            <small style={muted}>{c.detail}</small>
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </>
              )}
            </CalcResult>
            {result.ok && <CalcReliability r={reliability(workingsInputs, result.value.totals.unresolved.length)} />}
            {result.ok && (
              <CalcWarnings
                items={[
                  ...(result.value.totals.unresolved.length > 0 ? [`Not counted yet (needs watts and hours): ${result.value.totals.unresolved.map((u) => u.name).join(', ')}.`] : []),
                  ...result.warnings,
                ]}
              />
            )}
            {result.ok && <CalcWorkings w={workings} />}
          </>
        }
        summary={result.ok ? <>{hoursText(result.value.hours.low)} – {hoursText(result.value.hours.high)}{outageHours > 0 ? ` · ${outageName}` : ''}</> : undefined}
        detail={
          <>
            {result.ok && result.value.totals.devices.length > 0 && (
              <div className="ke-sr-plan" data-testid="br-plan">
                <h3 className="ke-sr-h3">Your priority plan{outageHours > 0 ? ` for ${outageName}` : ''}</h3>
                <p style={{ ...muted, margin: 0, fontSize: 13.5 }}>You decide what matters most — the starting suggestions come only from each device’s name. Switch things off from the bottom up when the battery runs low.</p>
                <div className="ke-sr-prios">
                  {result.value.totals.devices.map((d) => (
                    <label key={d.deviceId}>
                      <span>{d.name}</span>
                      <select aria-label={`${d.name} priority`} value={priorityOf(d.deviceId, d.name)} onChange={(e) => setPrio((p) => ({ ...p, [d.deviceId]: e.target.value as Priority }))}>
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>{PRIORITY_LABEL[p]}{prio[d.deviceId] ? '' : p === suggestPriority(d.name) ? ' (suggested)' : ''}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {plan.length > 0 && (
                  <table className="ke-sr-table" data-testid="br-plan-table">
                    <thead>
                      <tr>
                        <th scope="col">Keep running</th>
                        <th scope="col">Needs for this outage</th>
                        <th scope="col">With everything above</th>
                        <th scope="col">Fits?</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.map((t) => (
                        <tr key={t.priority} data-fits={t.fits}>
                          <th scope="row">
                            {PRIORITY_LABEL[t.priority]}
                            <small>{t.devices.join(', ')}</small>
                          </th>
                          <td>{fmt(t.neededWh.base, 0)} Wh</td>
                          <td>{fmt(t.cumulativeWh.base, 0)} Wh</td>
                          <td>
                            {t.fits === 'yes' ? 'Yes' : t.fits === 'tight' ? 'Only just' : 'No'}
                            {t.blocked.length > 0 && <small className="ke-sr-blocked">but {t.blocked.join(', ')} can’t run on this output</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {plan.length > 0 && <small style={muted}>Priority levels: {PRIORITIES.map((p) => `${PRIORITY_LABEL[p]} — ${PRIORITY_HINT[p].toLowerCase()}`).join('; ')}.</small>}
                <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                  <input type="checkbox" checked={medical || medicalNamed} disabled={medicalNamed} onChange={(e) => setMedical(e.target.checked)} data-testid="br-medical" /> Someone here depends on powered medical equipment
                </label>
                {(medical || medicalNamed) && (
                  <div className="ke-sr-alert" role="note" data-testid="br-medical-guidance">
                    <strong>Plan this one with professionals, not only with this estimate.</strong>
                    <ul>
                      <li>Ask the doctor or the equipment supplier how long it must run, its exact power draw, and what backup they recommend — and whether it has its own battery.</li>
                      <li>Keep a second option: where you would go if the backup runs short (a relative’s home with a generator, a health facility), and how you’d get there.</li>
                      <li>If you may need to go to a shelter, say so when you register and ask whether it has power for medical devices — not all do.</li>
                      <li>In an emergency call 119 (police) or 110 (fire and ambulance).</li>
                    </ul>
                  </div>
                )}
              </div>
            )}
            {car && (
              <div className="ke-sr-car" data-testid="v2l-runtime">
                <strong style={{ color: 'var(--ke-ink-strong)' }}>Your {vehicleName(car)} could help</strong>
                <span style={muted}>
                  Charged to{' '}
                  <input aria-label="Car charged to (%)" className="ke-sr-mini" inputMode="numeric" value={carCharge} onChange={(e) => setCarCharge(digits(e.target.value))} />% and keeping{' '}
                  <input aria-label="Keep for driving (%)" className="ke-sr-mini" inputMode="numeric" value={carKeep} onChange={(e) => setCarKeep(digits(e.target.value))} />% for driving,
                  {!carRun ? (
                    <> add the watts for your devices above to see how long its {car.specs.v2lKw!.value} kW vehicle-to-load socket could run them.</>
                  ) : carRun.ok ? (
                    <>
                      {' '}
                      its {car.specs.v2lKw!.value} kW vehicle-to-load socket could run these devices for about <strong style={{ color: 'var(--ke-ink-strong)' }}>{hoursText(carRun.value.hours)}</strong> ({fmt(carRun.value.usableKwh, 1)} kWh).
                    </>
                  ) : (
                    <> {carRun.message}</>
                  )}
                </span>
                {carPeakOver && <small style={{ ...muted, color: 'var(--ke-amber-text)' }}>Everything on at once ({fmt(loads.ok ? loads.value.simultaneousWatts : 0, 0)} W) is more than the socket’s {car.specs.v2lKw!.value} kW — run the big loads one at a time.</small>}
                {carRun?.ok && <small style={muted}>{carRun.warnings[0]}</small>}
              </div>
            )}
          </>
        }
        nextSteps={
          <CalcNextSteps>
            <ol>
              <li>Not enough hours? <Link href="/find-my-power">Find My Power</Link> suggests stations and power banks from what you need to run and for how long.</li>
              <li>Save your devices in <Link href="/my-energy">My Energy</Link> so this plan, the solar designer and the bill tools all use the same list.</li>
              <li>For a whole-home backup or a battery with solar, <Link href="/book">book an assessment</Link>.</li>
            </ol>
          </CalcNextSteps>
        }
        actions={
          <CalcActions>
            <Link className="ke-calc-action" href="/find-my-power">Find equipment that fits</Link>
            <Link className="ke-calc-action is-secondary" href="/book">Book an assessment</Link>
          </CalcActions>
        }
      />
    </section>
  )
}
