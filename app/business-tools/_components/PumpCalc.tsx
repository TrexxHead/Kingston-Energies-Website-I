'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { label, input, muted, fmt } from '@/app/my-energy/_components/ui'
import { CalcLayout, CalcInputs, CalcAdvanced, CalcResult, CalcMeaning, CalcReliability, CalcWarnings, CalcAssumptions, CalcWorkings, CalcNextSteps, CalcActions } from '@/components/calc/CalcKit'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'
import { buildWorkings } from '@/lib/energy/workings'
import { solarPumpSize } from '@/lib/energy/engine/farm'
import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, serverMessage, type FailureKind } from '@/lib/net/loadState'
import { PARISHES } from '@/lib/map/parishes'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const digits = (v: string) => v.replace(/[^\d.,]/g, '')
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Solar water-pump sizing with PVGIS sunshine for the farm's parish (worst month). */
export default function PumpCalc() {
  const [parish, setParish] = useState('st-catherine')
  const [water, setWater] = useState('')
  const [lift, setLift] = useState('')
  const [friction, setFriction] = useState('')
  const [drop, setDrop] = useState('')
  const [eff, setEff] = useState('')
  const [ctrl, setCtrl] = useState('')
  const [hours, setHours] = useState('')
  const [panelW, setPanelW] = useState('')
  const [store, setStore] = useState('')
  const [solar, setSolar] = useState<{ monthly: number[]; sd?: number[]; attribution: string } | { error: string | null; kind: FailureKind } | null>(null)
  const [solarAttempt, setSolarAttempt] = useState(0)

  useEffect(() => {
    const c = PARISHES.find((p) => p.id === parish)?.center
    if (!c) return
    setSolar(null)
    // 1 kWp facing south at 15° — a typical ground or roof mount for a pump array.
    const ctrl = new AbortController()
    fetchJson<{ yield: { monthly: number[]; monthlySd?: number[] }; attribution: string }>(`/api/solar/yield?lat=${c.lat}&lng=${c.lng}&tilt=15&aspect=0`, { signal: ctrl.signal, timeoutMs: 25_000 })
      .then((d) => setSolar({ monthly: d.yield.monthly, sd: d.yield.monthlySd, attribution: d.attribution }))
      .catch((e) => !ctrl.signal.aborted && setSolar({ error: serverMessage(e), kind: classifyFailure(e, navigator.onLine !== false) }))
    return () => ctrl.abort()
  }, [parish, solarAttempt])

  const r = useMemo(() => {
    if (!solar || 'error' in solar) return null
    return solarPumpSize({
      dailyWaterM3: (num(water) ?? 0) / 1000,
      staticLiftM: num(lift),
      frictionM: num(friction),
      seasonalDropM: num(drop),
      pumpEfficiency: num(eff) != null ? num(eff)! / 100 : undefined,
      controllerEfficiency: num(ctrl) != null ? num(ctrl)! / 100 : undefined,
      pumpingHours: num(hours),
      panelWatts: num(panelW),
      storageDays: num(store),
      monthlyKwhPerKwp: solar.monthly,
      monthlySd: solar.sd,
    })
  }, [solar, water, lift, friction, drop, eff, ctrl, hours, panelW, store])
  const fld = (id: string, t: string, v: string, set: (s: string) => void, hint?: string) => (
    <div>
      <label htmlFor={id} style={label}>{t}</label>
      <input id={id} style={input} inputMode="decimal" placeholder={hint} value={v} onChange={(e) => set(digits(e.target.value))} />
    </div>
  )

  const parishName = PARISHES.find((p) => p.id === parish)?.name ?? parish
  const sourced: SourcedInput[] = [
    { label: 'Parish', value: parishName, source: 'entered' as const },
    ...(water.trim() ? [{ label: 'Water a day', value: `${water} L`, source: 'entered' as const }] : []),
    ...(lift.trim() ? [{ label: 'Lift', value: `${lift} m`, source: 'entered' as const }] : []),
    ...(friction.trim() ? [{ label: 'Pipe friction', value: `${friction} m`, source: 'entered' as const }] : []),
    ...(drop.trim() ? [{ label: 'Dry-season drop', value: `${drop} m`, source: 'entered' as const }] : []),
    { label: 'Parish sunshine (EU PVGIS)', value: 'monthly kWh per kW of panels, 15° tilt facing south', source: 'reference' as const },
    { label: 'Pump efficiency', value: eff.trim() ? `${eff}%` : '30% / 40% / 50% (typical small solar pumps)', source: eff.trim() ? ('entered' as const) : ('assumed' as const) },
    ...(ctrl.trim() ? [{ label: 'Controller efficiency', value: `${ctrl}%`, source: 'entered' as const }] : []),
    ...(hours.trim() ? [{ label: 'Pumping hours', value: `${hours} h a day`, source: 'entered' as const }] : []),
    ...(panelW.trim() ? [{ label: 'Panel size', value: `${panelW} W`, source: 'entered' as const }] : []),
    ...(store.trim() ? [{ label: 'Days of storage', value: store, source: 'entered' as const }] : []),
  ]
  const ok = r?.ok ? r : null
  const rel = reliability(sourced, ok ? ok.warnings.length : 0)
  const workings = buildWorkings({
    method: [
      'Total head = lift + pipe friction + dry-season drop (metres).',
      'Energy to lift the water each day = 1000 kg/m³ × 9.81 m/s² × cubic metres × head, converted to kWh.',
      'Electricity needed = that energy ÷ (pump efficiency × controller efficiency).',
      'Panels = electricity a day ÷ what 1 kW of panels makes on an average day in the parish’s least sunny month (EU PVGIS).',
      'Where PVGIS gives the year-to-year spread, the higher figure sizes for that month in a duller-than-usual year.',
    ],
    inputs: sourced,
    sources: [solar && !('error' in solar) ? { name: `Solar data for ${parishName} (parish centre)`, publisher: solar.attribution } : null],
    assumptions: ok ? ok.assumptions.map((x) => x.description) : [],
  })
  const arrayText = ok ? (ok.value.hasRange ? `${Math.round(ok.value.pvKwp.low * 1000)}–${Math.round(ok.value.pvKwp.high * 1000)} W` : `about ${Math.round(ok.value.pvKwp.base * 1000)} W`) : ''

  const inputs = (
    <CalcInputs title="Solar water pump: how many panels?" id="pump-title">
      <p style={{ ...muted, margin: 0 }}>For irrigation, livestock or a tank. Sized for the least sunny month of an average year in your parish, using EU PVGIS solar data — with the spread for a duller year where PVGIS gives it.</p>
      <div className="ke-bt-fields">
        <div>
          <label htmlFor="pump-parish" style={label}>Parish</label>
          <select id="pump-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
            {PARISHES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pump-water" style={label}>Water needed a day (litres)</label>
          <input id="pump-water" style={input} inputMode="decimal" placeholder="e.g. 5,000" value={water} onChange={(e) => setWater(digits(e.target.value))} />
        </div>
        {fld('pump-lift', 'Lift: water level to outlet (m)', lift, setLift, 'Vertical height')}
        {fld('pump-hours', 'Hours a day it pumps', hours, setHours, 'Sun hours, e.g. 6')}
        {fld('pump-panel', 'Panel size you’re considering (W)', panelW, setPanelW, 'e.g. 400')}
      </div>
      <CalcAdvanced summary="Pipe friction, dry season, efficiencies and storage" defaultOpen={!!(friction || drop || eff || ctrl || store)}>
        <div className="ke-bt-fields">
          {fld('pump-friction', 'Pipe friction (m)', friction, setFriction, 'From the pipe chart (optional)')}
          {fld('pump-drop', 'Dry-season water level drop (m)', drop, setDrop, 'Optional')}
          {fld('pump-eff', 'Pump efficiency (%)', eff, setEff, 'Datasheet, optional')}
          {fld('pump-ctrl', 'Controller efficiency (%)', ctrl, setCtrl, 'If not in the pump figure')}
          {fld('pump-store', 'Days of water to store', store, setStore, 'For cloudy spells')}
        </div>
      </CalcAdvanced>
    </CalcInputs>
  )

  const results = (
    <>
      <CalcResult title="Pump array">
        {!solar ? (
          <p role="status" style={{ ...muted, margin: 0 }}>Getting solar data for the parish…</p>
        ) : 'error' in solar ? (
          <LoadNotice status={solar.kind === 'offline' ? 'offline' : 'failed'} failure={solar.kind} what="solar data for the parish" then="The array can’t be sized without it." message={solar.error} onRetry={() => setSolarAttempt((a) => a + 1)} testId="pump-solar-state" />
        ) : r && !r.ok ? (
          <p style={{ ...muted, margin: 0 }}>{r.message}</p>
        ) : ok ? (
          <>
            <div className="ke-bt-tiles">
              <div data-testid="pump-array">
                <span>Solar array</span>
                <strong>{arrayText}</strong>
                <small>{ok.value.hasRange ? `${Math.round(ok.value.pvKwp.base * 1000)} W in an average year` : 'one figure: your datasheet efficiency and no year-to-year data'}</small>
              </div>
              {ok.value.panels && <div data-testid="pump-panels"><span>Panels</span><strong>{ok.value.panels.low === ok.value.panels.high ? ok.value.panels.low : `${ok.value.panels.low}–${ok.value.panels.high}`} × {num(panelW)} W</strong><small>rounded up</small></div>}
              <div><span>Pump energy</span><strong>{fmt(ok.value.electricalKwhPerDay.base, 2)} kWh/day</strong><small>{fmt(ok.value.hydraulicKwhPerDay, 2)} kWh lifting the water</small></div>
              {ok.value.flowLpm != null && <div data-testid="pump-flow"><span>Pump must deliver</span><strong>{fmt(ok.value.flowLpm, 0)} L/min</strong><small>at {fmt(ok.value.head.total, 1)} m head — check the pump curve</small></div>}
              <div><span>Least sunny month</span><strong>{MONTH[ok.value.worstMonth]}</strong><small>{fmt(ok.value.worstDailyKwhPerKwp, 2)} kWh per kW of panels a day{ok.value.worstDailyKwhPerKwpLow != null ? `, ${fmt(ok.value.worstDailyKwhPerKwpLow, 2)} in a dull year` : ''}</small></div>
              {ok.value.storageLitres != null && <div><span>Storage tank</span><strong>{fmt(ok.value.storageLitres, 0)} L</strong><small>{num(store)} days of water</small></div>}
            </div>
            <p style={{ ...muted, fontSize: 13, margin: 0 }} data-testid="pump-head">
              Head {fmt(ok.value.head.total, 1)} m
              {ok.value.head.static != null && <> = lift {fmt(ok.value.head.static, 1)} m{ok.value.head.friction != null ? ` + friction ${fmt(ok.value.head.friction, 1)} m` : ' + friction (not entered)'}{ok.value.head.seasonal != null ? ` + dry-season drop ${fmt(ok.value.head.seasonal, 1)} m` : ''}</>}
            </p>
          </>
        ) : null}
      </CalcResult>
      {ok && (
        <>
          <CalcMeaning>
            <p>
              Panels of {arrayText} should pump {fmt((num(water) ?? 0), 0)} litres a day even in {MONTH[ok.value.worstMonth]}, the parish’s least sunny month
              {ok.value.hasRange ? '; the higher figure also covers a duller-than-usual year' : ''}. The rest of the year you will have spare water or spare hours.
            </p>
          </CalcMeaning>
          <CalcReliability r={rel} />
          <CalcWarnings items={ok.warnings} />
          <CalcAssumptions items={[...ok.assumptions.map((a) => <>{a.description}{a.value != null && <> ({a.value})</>}</>), solar && !('error' in solar) ? solar.attribution : '']} />
          <CalcWorkings w={workings} />
        </>
      )}
    </>
  )

  return (
    <CalcLayout
      inputs={inputs}
      results={results}
      summary={ok ? <>{arrayText} of panels</> : undefined}
      nextSteps={
        <CalcNextSteps>
          <ul>
            <li>Check the pump’s own curve can deliver the flow at your total head — a pump that is too small at that head will not keep up whatever the panels.</li>
            <li>Ask for the pump and controller datasheet efficiency; entering it replaces the 30–50% assumption with your pump’s figure.</li>
          </ul>
        </CalcNextSteps>
      }
      actions={
        <CalcActions>
          <Link className="ke-calc-action" href="/book">Book a site visit</Link>
          <Link className="ke-calc-action is-secondary" href="/contact">Ask about a pump system</Link>
        </CalcActions>
      }
    />
  )
}
