'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CircleCheck, CircleX, Star, Send } from 'lucide-react'
import { card, label, input, muted, h2, Btn, fmt } from '@/app/my-energy/_components/ui'
import { homeChargingOptions, drivingEnergy, homeChargingCost, EV_DEFAULTS } from '@/lib/energy/engine/ev'
import { weeklyToYearly } from '@/lib/energy/engine/units'
import { useActiveRecord } from '@/lib/refdata/useRefData'
import { tariffFromPublic } from '@/lib/refdata/types'
import { useMyVehicle, VehicleChip } from '@/components/garage/useMyVehicle'
import { plugsIn, vehicleName } from '@/lib/vehicles/vehicle'
import { PARISHES } from '@/lib/map/parishes'
import { CalcLayout, CalcInputs, CalcAdvanced, CalcResult, CalcMeaning, CalcReliability, CalcWarnings, CalcAssumptions, CalcWorkings, CalcNextSteps, CalcActions } from '@/components/calc/CalcKit'
import { LoadNotice } from '@/components/net/LoadNotice'
import { buildWorkings } from '@/lib/energy/workings'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'
import { analytics } from '@/lib/analytics'
import SlideField from '@/components/calc/SlideField'
import ChargeClock from './ChargeClock'
import { parkedHours } from '@/lib/charging/clock'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const digits = (v: string) => v.replace(/[^\d.,]/g, '')
const hrs = (h: number) => (h < 1 ? `${Math.max(5, Math.round((h * 60) / 5) * 5)} min` : `${h.toFixed(h < 10 ? 1 : 0)} h`)

export default function HomeChargingClient() {
  const { vehicles, vehicle, setPick } = useMyVehicle((v) => plugsIn(v.powertrain))
  const tariffState = useActiveRecord('tariff', 'residential')
  const tariffRec = tariffState.record
  const tariff = tariffRec ? tariffFromPublic(tariffRec) : null
  const [f, setF] = useState({ km: '', kwh100: '', battery: '', acKw: '', window: '10', household: '', price: '', eff: String(Math.round(EV_DEFAULTS.homeChargingEfficiency * 100)), otherKw: '' })
  useEffect(() => {
    if (!vehicle) return
    const sp = vehicle.specs
    setF((x) => ({
      ...x,
      km: vehicle.kmPerWeek ? String(vehicle.kmPerWeek) : x.km,
      kwh100: sp.kwhPer100km ? String(sp.kwhPer100km.value) : x.kwh100,
      battery: sp.batteryKwh ? String(sp.batteryKwh.value) : x.battery,
      acKw: sp.acChargeKw ? String(sp.acChargeKw.value) : x.acKw,
    }))
  }, [vehicle?.clientId]) // eslint-disable-line react-hooks/exhaustive-deps
  const [night, setNight] = useState({ from: 20, to: 6, touched: false })
  const setPark = (from: number, to: number) => {
    setNight({ from, to, touched: true })
    setF((x) => ({ ...x, window: String(parkedHours(from, to)) }))
  }
  const put = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: digits(e.target.value) })

  // Same engine as /ev-costs: distance → car kWh → wall kWh (÷ efficiency), 365.25-day year.
  const effPct = num(f.eff)
  const energy = useMemo(
    () => drivingEnergy({ kmPerYear: weeklyToYearly(num(f.km) ?? 0), evKwhPer100km: num(f.kwh100) ?? 0, homeShare: 1, homeEfficiency: effPct != null ? effPct / 100 : undefined }),
    [f.km, f.kwh100, effPct],
  )
  const carDailyKwh = energy.ok ? energy.value.battery.perDay : 0
  const dailyKwh = energy.ok ? energy.value.homeWall.perDay : 0
  const monthlyKwh = energy.ok ? energy.value.homeWall.perMonth : 0
  const result = useMemo(() => homeChargingOptions({ dailyKwh, batteryKwh: num(f.battery), carAcKw: num(f.acKw), windowHours: num(f.window) ?? 0 }), [dailyKwh, f.battery, f.acKw, f.window])
  const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10)
  const extra = useMemo(() => {
    if (!energy.ok) return null
    const house = num(f.household)
    const c = homeChargingCost({ homeKwhPerYear: energy.value.homeWall.perYear, householdMonthlyKwh: tariff ? house : undefined, tariff, homePricePerKwh: num(f.price), onDate: today })
    if (!c.ok) return null
    return { cost: c.value.perMonth, perYear: c.value.perYear, how: c.value.source === 'tariff' ? `at the approved JPS tariff on top of your ${fmt(house ?? 0, 0)} kWh a month` : `at your J$${fmt(c.value.pricePerKwh, 2)} per kWh` }
  }, [energy, f.household, f.price, tariff, today])
  // Charger plus the rest of the house at the same time (15.2): a rough check that the supply isn't overloaded.
  const otherKw = num(f.otherKw)
  const [chosen, setChosen] = useState<string | null>(null)
  const rec = result.ok ? result.value.recommended : null
  const picked = result.ok ? (result.value.options.find((o) => o.id === (chosen ?? rec)) ?? null) : null

  const effDefault = String(Math.round(EV_DEFAULTS.homeChargingEfficiency * 100))
  const shown: [keyof typeof f, string, string, boolean?][] = [
    ['km', 'Kilometres a week', `${f.km} km`],
    ['kwh100', 'Energy use', `${f.kwh100} kWh per 100 km`],
    ['battery', 'Battery size', `${f.battery} kWh`],
    ['acKw', 'Car’s AC charging limit', `${f.acKw} kW`],
    ['window', 'Hours parked at home', `${f.window} h`, !night.touched],
    ['eff', 'Charging efficiency', `${f.eff}%`, f.eff === effDefault],
    ['household', 'Home use now', `${f.household} kWh a month`],
    ['price', 'Your price per kWh', `J$${f.price}`],
    ['otherKw', 'Other appliances while charging', `${f.otherKw} kW`],
  ]
  const sourced: SourcedInput[] = [
    ...shown.filter(([k]) => f[k].trim() !== '' && (k !== 'household' || tariff) && (k !== 'price' || !tariff)).map(([, l, v, pre]) => ({ label: l, value: v, source: pre ? ('assumed' as const) : ('entered' as const) })),
    ...(tariff && f.household.trim() ? [{ label: 'JPS tariff', value: tariff.name, source: 'reference' as const }] : []),
  ]
  const workings = buildWorkings({
    method: [
      'Car energy a day = kilometres a week × 52.18 ÷ 365.25 ÷ 100 × kWh per 100 km.',
      'Energy from the wall = car energy ÷ charging efficiency — that is what the meter counts.',
      'Hours a night for each option = wall kWh a day ÷ the charging rate, where the rate is the lower of the charger’s and your car’s AC limit.',
      '“Enough for you” = the hours fit inside the time the car is parked at home.',
      tariff ? 'What it adds = the JPS bill with the charging added minus the bill without it, on the tariff in force today.' : 'What it adds = wall kWh × your price per kWh.',
    ],
    inputs: sourced,
    sources: [tariff && f.household.trim() && tariffRec ? { name: tariffRec.name, publisher: tariffRec.source.title, date: tariffRec.effectiveFrom, dateLabel: 'in force from' as const, url: tariffRec.source.url ?? undefined } : null],
    assumptions: [...(energy.ok ? energy.assumptions.map((a) => a.description) : []), ...(result.ok ? result.assumptions.map((a) => a.description) : [])],
  })

  const warnings = [
    ...(result.ok && !rec ? [`None of these puts a full day’s driving back in ${f.window} hours — top up at a public fast charger on long days, or charge for longer.`] : []),
    ...(!energy.ok && (num(f.km) ?? 0) > 0 && (num(f.kwh100) ?? 0) > 0 ? [energy.message] : []),
  ]
  const rel = reliability(sourced, warnings.length)

  const inputs = (
    <CalcInputs title="Your driving" id="hc-you">
      <SlideField id="hc-km" text="How far you drive" unit="km a week" value={f.km} onChange={put('km')} min={0} max={800} step={10} />
      <SlideField id="hc-kwh" text="Energy use" unit="kWh/100 km" value={f.kwh100} onChange={put('kwh100')} min={8} max={35} step={0.5} hint={f.kwh100 ? undefined : 'On the car’s trip screen or spec sheet. Small cars are often 14–18.'} />
      <h3 className="ke-hc-h3">When it’s home</h3>
      <ChargeClock from={night.from} to={night.to} onChange={setPark} needHours={dailyKwh > 0 && picked ? picked.hoursPerDay : null} chargerLabel={picked?.label ?? null} />
      <h3 className="ke-hc-h3">What it adds to your bill</h3>
      {tariff ? (
        <Field id="hc-house" l="Your home’s use now (kWh / month)" v={f.household} on={set('household')} hint="From your JPS bill" />
      ) : (
        <Field id="hc-price" l="Your price (J$ per kWh)" v={f.price} on={set('price')} hint="Bill total ÷ kWh" />
      )}
      {tariffState.failed && <LoadNotice status={tariffState.status} failure={tariffState.failure} what="today’s JPS tariff" onRetry={tariffState.retry} compact testId="hc-tariff-state" />}
      <CalcAdvanced summary="Battery size and more options">
        <div className="ke-hc-row">
          <Field id="hc-bat" l="Battery size (kWh)" v={f.battery} on={set('battery')} hint="For 20% to full" />
          <Field id="hc-ac" l="Car’s AC charging limit (kW)" v={f.acKw} on={set('acKw')} hint="Onboard charger" />
        </div>
        <div className="ke-hc-row">
          <Field id="hc-eff" l="Charging efficiency (%)" v={f.eff} on={set('eff')} hint="Typical 85–92" />
          <Field id="hc-other" l="Other appliances on while charging (kW)" v={f.otherKw} on={set('otherKw')} hint="e.g. 2 for an AC and fridge" />
        </div>
      </CalcAdvanced>
    </CalcInputs>
  )

  const results = (
    <>
      <CalcResult title="What charging adds" testId="hc-result">
        {dailyKwh > 0 ? (
          <p style={{ ...muted, margin: 0 }}>
            Your car uses about <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(carDailyKwh, 1)} kWh a day</strong>. With charging losses you draw <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(dailyKwh, 1)} kWh a day</strong> from the wall ({fmt(monthlyKwh, 0)} kWh a month) — that’s what the meter counts.
          </p>
        ) : (
          <p style={{ ...muted, margin: 0 }}>Enter your kilometres a week and your car’s energy use to start.</p>
        )}
        {extra ? (
          <p style={{ ...muted, margin: 0 }} data-testid="hc-extra">
            Charging at home adds about <strong style={{ color: 'var(--ke-ink-strong)' }}>J${fmt(Math.round(extra.cost), 0)} a month</strong> (J${fmt(Math.round(extra.perYear), 0)} a year) {extra.how}. The <Link href="/ev-costs" style={{ color: 'var(--ke-accent-text)' }}>EV vs petrol calculator</Link> uses the same method, so the two agree.
          </p>
        ) : dailyKwh > 0 ? (
          <p style={{ ...muted, margin: 0 }}>{tariff ? 'Enter your monthly kWh to see what charging adds.' : tariffState.status === 'loading' ? 'Loading today’s JPS tariff…' : tariffState.failed ? 'Enter your price per kWh to see what charging adds.' : 'Enter your price per kWh to see what charging adds — we don’t guess tariffs.'}</p>
        ) : null}
      </CalcResult>
      <CalcResult title="Your options">
        {!result.ok ? (
          <p style={{ ...muted, margin: 0 }}>{result.message}</p>
        ) : (
          <div role="radiogroup" aria-label="Charging option" style={{ display: 'grid', gap: 10 }}>
            {result.value.options.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={picked?.id === o.id} className="ke-hc-opt" onClick={() => setChosen(o.id)} data-option={o.id}>
                <span className="ke-hc-opt__top">
                  <strong>{o.label}</strong>
                  {rec === o.id && (
                    <span className="ke-hc-rec">
                      <Star size={12} aria-hidden /> Enough for you
                    </span>
                  )}
                </span>
                <span className="ke-hc-opt__fig">
                  {o.fitsWindow ? <CircleCheck size={15} aria-hidden color="var(--ke-green-400)" /> : <CircleX size={15} aria-hidden color="#f6a5a5" />}
                  {hrs(o.hoursPerDay)} a night for your driving
                  {o.fullHours != null && <> · {hrs(o.fullHours)} from 20% to full</>}
                </span>
                <span className="ke-hc-opt__sub">
                  {fmt(o.rateKw, 1)} kW{o.limitedByCar ? ` (your car’s limit; the charger could do ${fmt(o.chargerKw, 1)} kW)` : ''} · {o.breakerA} A breaker · {o.note}
                </span>
              </button>
            ))}
          </div>
        )}
      </CalcResult>
      {result.ok && (
        <CalcMeaning>
          <p>
            “Enough for you” means fast enough to put back a day’s driving overnight — not that your wiring is suitable. Any new circuit, or charging every night from an existing socket, should be checked by a licensed electrician first.
          </p>
          {picked && otherKw != null && otherKw > 0 && (
            <p data-testid="hc-simultaneous">
              With the charger ({fmt(picked.chargerKw, 1)} kW) and about {fmt(otherKw, 1)} kW of other appliances on at once, your home would draw around <strong>{fmt(picked.chargerKw + otherKw, 1)} kW</strong>. Whether your panel and JPS service can carry that is for a licensed electrician to check — it isn’t something this tool can confirm.
            </p>
          )}
        </CalcMeaning>
      )}
      {result.ok && sourced.length > 0 && <CalcReliability r={rel} />}
      <CalcWarnings items={warnings} />
      {result.ok && <CalcAssumptions items={[...result.assumptions.map((a) => a.description), ...(result.warnings[0] ? [result.warnings[0]] : [])]} />}
      {result.ok && <CalcWorkings w={workings} />}
    </>
  )

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{CSS}</style>
      <VehicleChip vehicles={vehicles} vehicle={vehicle} onPick={setPick} returnTo="/home-charging" emptyText="Add your EV in My Garage and these fill in." />
      <CalcLayout
        inputs={inputs}
        results={results}
        summary={dailyKwh > 0 ? <>{fmt(dailyKwh, 1)} kWh a day from the wall{extra ? ` · J$${fmt(Math.round(extra.cost), 0)} a month` : ''}</> : undefined}
        nextSteps={
          <CalcNextSteps>
            <ul>
              <li>
                Charging at midday from your own panels can cut what you buy from JPS — but only from power your panels make beyond what the house is using, the panels themselves aren’t free, and power you’d otherwise export may have earned a credit. <Link href="/solar">Size solar with your car included</Link>, or price a <Link href="/ev-costs">solar-surplus charging scenario</Link>.
              </li>
              <li>Have a licensed electrician check your panel and JPS service before adding a charger or charging nightly from a socket.</li>
            </ul>
          </CalcNextSteps>
        }
        actions={
          <CalcActions>
            {picked && picked.id !== 'outlet' ? <a className="ke-calc-action" href="#hc-q">Get a charger installed</a> : <Link className="ke-calc-action" href="/book">Book an electrician’s visit</Link>}
            <Link className="ke-calc-action is-secondary" href="/ev-costs">Compare with petrol</Link>
          </CalcActions>
        }
      />
      {picked && picked.id !== 'outlet' && <QuoteForm vehicle={vehicle ? vehicleName(vehicle) : 'Not added'} option={picked.label} dailyKwh={dailyKwh} carAcKw={num(f.acKw) ?? null} />}
    </div>
  )
}

function Field({ id, l, v, on, hint }: { id: string; l: string; v: string; on: (e: { target: { value: string } }) => void; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} style={label}>{l}</label>
      <input id={id} style={input} inputMode="decimal" value={v} onChange={on} placeholder={hint} />
    </div>
  )
}

function QuoteForm({ vehicle, option, dailyKwh, carAcKw }: { vehicle: string; option: string; dailyKwh: number; carAcKw: number | null }) {
  const [q, setQ] = useState({ name: '', email: '', phone: '', parish: '', parking: 'driveway', distance: '', note: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [msg, setMsg] = useState<string | null>(null)
  async function send() {
    setState('sending')
    setMsg(null)
    const res = await fetch('/api/home-charging/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: q.name, email: q.email, phone: q.phone || undefined, parish: q.parish || undefined, note: q.note || undefined, plan: { vehicle, option, dailyKwh, carAcKw, parking: q.parking, panelDistanceM: num(q.distance) ?? null } }),
    }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (res?.ok) (setState('sent'), analytics.trackEnquiry('home_charging_survey'))
    else {
      setState('error')
      setMsg(j?.error ?? 'Could not send — please try again.')
    }
  }
  if (state === 'sent')
    return (
      <section style={card} aria-live="polite">
        <h2 style={h2}>Request sent</h2>
        <p style={{ ...muted, margin: '8px 0 0' }}>We’ll be in touch to arrange a survey of your panel, supply and cable route. Nothing is booked or charged yet.</p>
      </section>
    )
  return (
    <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="hc-q">
      <h2 id="hc-q" style={h2}>
        <Send size={17} aria-hidden style={{ verticalAlign: '-2px' }} /> Get a home charger installed
      </h2>
      <p style={{ ...muted, margin: 0 }}>For a {option.toLowerCase()}. A licensed electrician surveys first — panel capacity, your JPS service and the cable route — then quotes.</p>
      <div className="ke-hc-row3">
        <TextField id="q-name" l="Name" v={q.name} on={(v) => setQ({ ...q, name: v })} />
        <TextField id="q-email" l="E-mail" v={q.email} on={(v) => setQ({ ...q, email: v })} />
        <TextField id="q-phone" l="Phone (optional)" v={q.phone} on={(v) => setQ({ ...q, phone: v })} />
      </div>
      <div className="ke-hc-row3">
        <div>
          <label htmlFor="q-parish" style={label}>Parish</label>
          <select id="q-parish" style={input} value={q.parish} onChange={(e) => setQ({ ...q, parish: e.target.value })}>
            <option value="">Choose…</option>
            {PARISHES.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-park" style={label}>Where you park</label>
          <select id="q-park" style={input} value={q.parking} onChange={(e) => setQ({ ...q, parking: e.target.value })}>
            <option value="garage">Garage / carport</option>
            <option value="driveway">Driveway</option>
            <option value="street">On the street</option>
            <option value="apartment">Apartment / shared parking</option>
          </select>
        </div>
        <TextField id="q-dist" l="Metres from the electrical panel (about)" v={q.distance} on={(v) => setQ({ ...q, distance: digits(v) })} />
      </div>
      <TextField id="q-note" l="Anything else (optional)" v={q.note} on={(v) => setQ({ ...q, note: v })} />
      {msg && <p role="alert" style={{ ...muted, color: 'var(--ke-danger-text)', margin: 0 }}>{msg}</p>}
      <div>
        <Btn onClick={send} disabled={state === 'sending' || !q.name.trim() || !q.email.includes('@')}>
          {state === 'sending' ? 'Sending…' : 'Request a survey and quote'}
        </Btn>
      </div>
    </section>
  )
}

function TextField({ id, l, v, on }: { id: string; l: string; v: string; on: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} style={label}>{l}</label>
      <input id={id} style={input} value={v} onChange={(e) => on(e.target.value)} />
    </div>
  )
}

const CSS = `
.ke-hc-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ke-hc-row3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.ke-hc-opt{display:grid;gap:5px;text-align:left;padding:14px 16px;border-radius:14px;border:1px solid rgb(var(--ke-fg-rgb) / .12);background:rgb(var(--ke-fg-rgb) / .03);color:var(--ke-dark-text);cursor:pointer}
.ke-hc-opt[aria-checked="true"]{border-color:var(--ke-green-400);background:rgba(62,207,142,.08)}
.ke-hc-opt__top{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
.ke-hc-opt__top strong{color:var(--ke-ink-strong);font-size:15px}
.ke-hc-opt__fig{display:flex;gap:6px;align-items:center;font-size:14px;color:var(--ke-ink-strong)}
.ke-hc-opt__sub{font-size:12.5px;color:var(--ke-dark-text-muted);line-height:1.45}
.ke-hc-rec{display:inline-flex;gap:4px;align-items:center;font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:rgba(62,207,142,.16);color:var(--ke-accent-text)}
@media (max-width:860px){.ke-hc-row3{grid-template-columns:1fr}}
.ke-hc-h3{font-size:15px;font-weight:700;color:var(--ke-ink-strong);margin:6px 0 0}
@media (max-width:420px){.ke-hc-row{grid-template-columns:1fr}}
`
