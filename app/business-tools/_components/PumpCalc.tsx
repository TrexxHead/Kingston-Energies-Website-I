'use client'

import { useEffect, useMemo, useState } from 'react'
import { card, label, input, muted, h2, fmt } from '@/app/my-energy/_components/ui'
import { solarPumpSize } from '@/lib/energy/engine/farm'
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
  const [solar, setSolar] = useState<{ monthly: number[]; sd?: number[]; attribution: string } | { error: string } | null>(null)

  useEffect(() => {
    const c = PARISHES.find((p) => p.id === parish)?.center
    if (!c) return
    setSolar(null)
    // 1 kWp facing south at 15° — a typical ground or roof mount for a pump array.
    fetch(`/api/solar/yield?lat=${c.lat}&lng=${c.lng}&tilt=15&aspect=0`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error ?? 'Solar data is unavailable right now.')
        setSolar({ monthly: d.yield.monthly, sd: d.yield.monthlySd, attribution: d.attribution })
      })
      .catch((e: Error) => setSolar({ error: e.message }))
  }, [parish])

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

  return (
    <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="pump-title">
      <div>
        <h2 id="pump-title" style={h2}>Solar water pump: how many panels?</h2>
        <p style={{ ...muted, margin: '6px 0 0' }}>For irrigation, livestock or a tank. Sized for the least sunny month of an average year in your parish, using EU PVGIS solar data — with the spread for a duller year where PVGIS gives it.</p>
      </div>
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
        {fld('pump-friction', 'Pipe friction (m)', friction, setFriction, 'From the pipe chart (optional)')}
        {fld('pump-drop', 'Dry-season water level drop (m)', drop, setDrop, 'Optional')}
        {fld('pump-hours', 'Hours a day it pumps', hours, setHours, 'Sun hours, e.g. 6')}
        {fld('pump-eff', 'Pump efficiency (%)', eff, setEff, 'Datasheet, optional')}
        {fld('pump-ctrl', 'Controller efficiency (%)', ctrl, setCtrl, 'If not in the pump figure')}
        {fld('pump-panel', 'Panel size you’re considering (W)', panelW, setPanelW, 'e.g. 400')}
        {fld('pump-store', 'Days of water to store', store, setStore, 'For cloudy spells')}
      </div>
      <div className="ke-bt-result" aria-live="polite">
        {!solar ? (
          <p style={{ ...muted, margin: 0 }}>Getting solar data for the parish…</p>
        ) : 'error' in solar ? (
          <p style={{ ...muted, margin: 0 }}>{solar.error} We can’t size the array without it.</p>
        ) : r && !r.ok ? (
          <p style={{ ...muted, margin: 0 }}>{r.message}</p>
        ) : r?.ok ? (
          <>
            <div className="ke-bt-tiles">
              <div data-testid="pump-array">
                <span>Solar array</span>
                <strong>{r.value.hasRange ? `${Math.round(r.value.pvKwp.low * 1000)}–${Math.round(r.value.pvKwp.high * 1000)} W` : `about ${Math.round(r.value.pvKwp.base * 1000)} W`}</strong>
                <small>{r.value.hasRange ? `${Math.round(r.value.pvKwp.base * 1000)} W in an average year` : 'one figure: your datasheet efficiency and no year-to-year data'}</small>
              </div>
              {r.value.panels && <div data-testid="pump-panels"><span>Panels</span><strong>{r.value.panels.low === r.value.panels.high ? r.value.panels.low : `${r.value.panels.low}–${r.value.panels.high}`} × {num(panelW)} W</strong><small>rounded up</small></div>}
              <div><span>Pump energy</span><strong>{fmt(r.value.electricalKwhPerDay.base, 2)} kWh/day</strong><small>{fmt(r.value.hydraulicKwhPerDay, 2)} kWh lifting the water</small></div>
              {r.value.flowLpm != null && <div data-testid="pump-flow"><span>Pump must deliver</span><strong>{fmt(r.value.flowLpm, 0)} L/min</strong><small>at {fmt(r.value.head.total, 1)} m head — check the pump curve</small></div>}
              <div><span>Least sunny month</span><strong>{MONTH[r.value.worstMonth]}</strong><small>{fmt(r.value.worstDailyKwhPerKwp, 2)} kWh per kW of panels a day{r.value.worstDailyKwhPerKwpLow != null ? `, ${fmt(r.value.worstDailyKwhPerKwpLow, 2)} in a dull year` : ''}</small></div>
              {r.value.storageLitres != null && <div><span>Storage tank</span><strong>{fmt(r.value.storageLitres, 0)} L</strong><small>{num(store)} days of water</small></div>}
            </div>
            <p style={{ ...muted, fontSize: 13, margin: 0 }} data-testid="pump-head">
              Head {fmt(r.value.head.total, 1)} m
              {r.value.head.static != null && <> = lift {fmt(r.value.head.static, 1)} m{r.value.head.friction != null ? ` + friction ${fmt(r.value.head.friction, 1)} m` : ' + friction (not entered)'}{r.value.head.seasonal != null ? ` + dry-season drop ${fmt(r.value.head.seasonal, 1)} m` : ''}</>}
            </p>
            <ul style={{ ...muted, fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
              {r.assumptions.map((a) => <li key={a.id}>{a.description}{a.value != null && <> ({a.value})</>}</li>)}
              {r.warnings.map((w) => <li key={w}>{w}</li>)}
              <li>{solar.attribution}</li>
            </ul>
          </>
        ) : null}
      </div>
    </section>
  )
}
