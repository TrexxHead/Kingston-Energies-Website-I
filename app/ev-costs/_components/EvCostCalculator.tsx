'use client'

import { useEffect, useMemo, useState } from 'react'
import { label, input, muted, fmt } from '@/app/my-energy/_components/ui'
import { evCostComparison, type EvCostInput } from '@/lib/energy/engine/ev'
import EvOwnership from './EvOwnership'
import MoneyRace from './MoneyRace'
import SlideField from '@/components/calc/SlideField'
import { useBills, usualMonthlyKwh } from '@/lib/bills/useBills'
import { weeklyToYearly } from '@/lib/energy/engine/units'
import { useActiveRecord, useRecords } from '@/lib/refdata/useRefData'
import { PartialNotice, StaleNote } from '@/components/net/LoadNotice'
import { tariffFromPublic, type PublicRecord } from '@/lib/refdata/types'
import { EveningWhy } from '@/components/energy/ChargePrice'
import { periodText } from '@/lib/refdata/chargingPrice'
import { useMyVehicle, VehicleChip } from '@/components/garage/useMyVehicle'
import Link from 'next/link'
import { CalcLayout, CalcInputs, CalcAdvanced, CalcResult, CalcMeaning, CalcReliability, CalcWarnings, CalcAssumptions, CalcWorkings, CalcNextSteps, CalcActions } from '@/components/calc/CalcKit'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'
import { buildWorkings } from '@/lib/energy/workings'

/**
 * EV vs petrol energy-cost calculator (roadmap P3). Prices come from
 * approved reference data (Petrojam-based pump prices, JPS tariff, operator
 * charging prices) when staff have entered them; otherwise the visitor
 * types their own, and the result says whose figure it used.
 */

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const money = (v: number) => `J$${fmt(Math.round(v), 0)}`

export default function EvCostCalculator() {
  // Only pump prices are what drivers pay — a newer ex-refinery notice must not displace them.
  const fuelState = useActiveRecord('fuel_price', 'pump_average')
  const tariffState = useActiveRecord('tariff', 'residential')
  const fuel = fuelState.record
  const tariffRec = tariffState.record
  const priceState = useRecords('charging_price')
  const chargingPrices: PublicRecord<'charging_price'>[] = priceState.records

  const pumpGrades = fuel && fuel.data.basis === 'pump_average' ? fuel.data.grades : []
  const [kmPerWeek, setKmPerWeek] = useState('300')
  const [lPer100, setLPer100] = useState('')
  const [grade, setGrade] = useState('')
  const [ownPetrol, setOwnPetrol] = useState('')
  const [kwhPer100, setKwhPer100] = useState('')
  const [homePct, setHomePct] = useState('80')
  const [household, setHousehold] = useState('')
  const [homePrice, setHomePrice] = useState('')
  const [publicOp, setPublicOp] = useState('')
  const [ownPublic, setOwnPublic] = useState('')
  const [premium, setPremium] = useState('')
  const [when, setWhen] = useState('std')
  const [hybridL, setHybridL] = useState('')
  const [solarPct, setSolarPct] = useState('')
  const [solarValue, setSolarValue] = useState('')

  // My Garage: an EV fills the electric side; a hybrid fills the petrol side (your hybrid vs an EV).
  const { vehicles, vehicle, setPick } = useMyVehicle()
  useEffect(() => {
    if (!vehicle) return
    const sp = vehicle.specs
    if (vehicle.kmPerWeek) setKmPerWeek(String(vehicle.kmPerWeek))
    if (vehicle.powertrain === 'hev') {
      if (sp.litresPer100km) setLPer100(String(sp.litresPer100km.value))
      return
    }
    if (sp.kwhPer100km) setKwhPer100(String(sp.kwhPer100km.value))
    if (vehicle.homeCharging === 'none') setHomePct('0')
  }, [vehicle?.clientId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Kept JPS bills fill in the home's use and what each kWh costs.
  const { bills } = useBills()
  const usual = usualMonthlyKwh(bills)
  const lastBill = bills.filter((b) => b.kwh > 0 && b.currentCharges > 0).pop()
  useEffect(() => {
    if (usual) setHousehold((h) => h || String(usual.kwh))
    if (lastBill) setHomePrice((p) => p || (lastBill.currentCharges / lastBill.kwh).toFixed(2))
  }, [usual?.kwh, lastBill?.periodEnd]) // eslint-disable-line react-hooks/exhaustive-deps

  const selectedGrade = pumpGrades.find((g) => g.grade === grade) ?? pumpGrades[0]
  const petrolPrice = num(ownPetrol) ?? selectedGrade?.pricePerLitre
  const op = chargingPrices.find((c) => c.id === publicOp)
  // Operators with time-of-day prices: the visitor picks when they usually charge.
  const times = op
    ? [
        ...(op.data.pricePerKwh != null ? [{ key: 'std', label: op.data.periods?.length ? 'Standard hours' : 'Any time', price: op.data.pricePerKwh }] : []),
        ...(op.data.periods ?? []).map((b, i) => ({ key: `b${i}`, label: periodText(b), price: b.pricePerKwh })),
      ]
    : []
  const timeChoice = times.find((t) => t.key === when) ?? times[0]
  const publicPrice = num(ownPublic) ?? timeChoice?.price ?? undefined
  const tariff = tariffRec ? tariffFromPublic(tariffRec) : undefined

  const calcInput = useMemo(
    (): EvCostInput => ({
      kmPerYear: weeklyToYearly(num(kmPerWeek) ?? 0),
        petrolLPer100km: num(lPer100) ?? 0,
        petrolPricePerL: petrolPrice ?? 0,
        evKwhPer100km: num(kwhPer100) ?? 0,
        homeShare: Math.min(100, Math.max(0, num(homePct) ?? 0)) / 100,
        householdMonthlyKwh: tariff && household.trim() ? num(household) : undefined,
        tariff: household.trim() ? tariff : undefined,
        homePricePerKwh: num(homePrice),
        publicPricePerKwh: publicPrice,
        purchasePremium: num(premium),
        hybridLPer100km: num(hybridL),
        solarShare: Math.min(100, Math.max(0, num(solarPct) ?? 0)) / 100,
        solarValuePerKwh: num(solarValue) ?? 0,
        onDate: new Date().toISOString().slice(0, 10),
      }),
    [kmPerWeek, lPer100, petrolPrice, kwhPer100, homePct, household, tariff, homePrice, publicPrice, premium, hybridL, solarPct, solarValue],
  )
  const result = useMemo(() => evCostComparison(calcInput), [calcInput])
  const homeShare = num(homePct) ?? 0

  const field = (id: string, text: string, value: string, set: (v: string) => void, hint?: string) => (
    <div>
      <label htmlFor={id} style={label}>{text}</label>
      <input id={id} style={input} inputMode="decimal" placeholder={hint} value={value} onChange={(e) => set(e.target.value.replace(/[^\d.,]/g, ''))} />
    </div>
  )
  const max = result.ok ? Math.max(result.value.petrolPerYear, result.value.evPerYear, 1) : 1

  // Where each input came from, for "How reliable is this?" (audit §23.4).
  const fromGarage = !!vehicle
  const sourced: SourcedInput[] = [
    { label: 'Kilometres a week', value: `${fmt(num(kmPerWeek) ?? 0, 0)} km`, source: kmPerWeek === '300' && !(fromGarage && vehicle?.kmPerWeek) ? 'assumed' : 'entered' },
    ...(lPer100.trim() ? [{ label: 'Petrol car fuel use', value: `${lPer100} L per 100 km`, source: 'entered' as const }] : []),
    ...(ownPetrol.trim()
      ? [{ label: 'Petrol price', value: `J$${ownPetrol} a litre`, source: 'entered' as const }]
      : selectedGrade
        ? [{ label: 'Petrol price', value: `J$${fmt(selectedGrade.pricePerLitre, 2)} a litre (${selectedGrade.grade})`, source: 'reference' as const }]
        : []),
    ...(kwhPer100.trim() ? [{ label: 'EV energy use', value: `${kwhPer100} kWh per 100 km`, source: 'entered' as const }] : []),
    { label: 'Share charged at home', value: `${fmt(homeShare, 0)}%`, source: homePct === '80' && !(fromGarage && vehicle?.homeCharging === 'none') ? 'assumed' : 'entered' },
    ...(homeShare > 0
      ? household.trim() && tariff
        ? [
            { label: 'Home use', value: `${household} kWh a month`, source: 'entered' as const },
            { label: 'JPS tariff', value: tariff.name, source: 'reference' as const },
          ]
        : homePrice.trim()
          ? [{ label: 'Home price per kWh', value: `J$${homePrice}`, source: 'entered' as const }]
          : []
      : []),
    ...(homeShare < 100
      ? ownPublic.trim()
        ? [{ label: 'Public charging price', value: `J$${ownPublic} per kWh`, source: 'entered' as const }]
        : timeChoice && op
          ? [{ label: 'Public charging price', value: `J$${fmt(timeChoice.price, 2)} per kWh (${op.data.operator}, ${timeChoice.label.toLowerCase()})`, source: 'reference' as const }]
          : []
      : []),
    ...(num(solarPct) ? [{ label: 'Home charging from solar surplus', value: `${solarPct}%`, source: 'entered' as const }] : []),
  ]
  const rel = reliability(sourced, result.ok ? result.warnings.length : 0)
  const workings = buildWorkings({
    method: [
      'Yearly distance = kilometres a week × 52.18 (a year is 365.25 days).',
      'Petrol a year = yearly km ÷ 100 × litres per 100 km × the petrol price.',
      'EV energy = yearly km ÷ 100 × kWh per 100 km, split between home and public charging, plus the energy lost while charging.',
      homeShare > 0
        ? household.trim() && tariff
          ? 'Home charging = what the JPS bill would be with the car’s charging added, minus the bill without it, using the tariff in force today.'
          : 'Home charging = home kWh × your price per kWh.'
        : '',
      num(solarPct) ? 'The share charged from midday solar surplus is valued at what that surplus would otherwise earn, not the grid price.' : '',
      homeShare < 100 ? 'Public charging = public kWh × the public price per kWh. Session and idle fees are listed separately, not added.' : '',
      'Yearly saving = petrol a year − EV energy a year.',
    ],
    inputs: sourced,
    sources: [
      !ownPetrol.trim() && selectedGrade && fuel && { name: fuel.name, publisher: fuel.source.title, date: fuel.source.retrievedAt, url: fuel.source.url ?? undefined },
      homeShare > 0 && !!household.trim() && tariffRec && { name: tariffRec.name, publisher: tariffRec.source.title, date: tariffRec.effectiveFrom, dateLabel: 'in force from' as const, url: tariffRec.source.url ?? undefined },
      homeShare < 100 && !ownPublic.trim() && op && { name: `${op.data.operator} charging prices`, publisher: op.source.title, date: op.source.retrievedAt, url: op.source.url ?? undefined },
    ],
    assumptions: result.ok ? result.assumptions.map((a) => a.description) : [],
  })

  const inputs = (
    <>
      <PartialNotice
        sources={[
          { what: 'Average pump prices', status: fuelState.status, failure: fuelState.failure, leavesOut: 'type the price you pay at the pump instead', retry: fuelState.retry },
          { what: 'Today’s JPS tariff', status: tariffState.status, failure: tariffState.failure, leavesOut: 'enter your home price per kWh instead', retry: tariffState.retry },
          { what: 'Public charging prices', status: priceState.status, failure: priceState.failure, leavesOut: 'type a public charging price instead', retry: priceState.retry },
        ]}
      />
      <VehicleChip vehicles={vehicles} vehicle={vehicle} onPick={setPick} returnTo="/ev-costs" emptyText="Add your EV or hybrid in My Garage and its figures fill in here." />
      {vehicle?.powertrain === 'hev' && <p style={{ ...muted, margin: 0 }}>Your hybrid’s petrol use is filled in on the petrol side, so this compares it with going fully electric.</p>}
      <CalcInputs title="Your driving" id="drive-title">
        <SlideField id="ev-km" text="You drive" unit="km a week" value={kmPerWeek} onChange={setKmPerWeek} min={20} max={1000} step={10} />
        <SlideField id="ev-l" text="Petrol car uses" unit="L / 100 km" value={lPer100} onChange={setLPer100} min={4} max={20} step={0.5} picks={[{ label: 'Small car, 7', value: 7 }, { label: 'Bigger car, 9', value: 9 }, { label: 'SUV or pickup, 12', value: 12 }]} hint="Pick the closest, or use the figure on your car’s trip computer." />
        <div>
          <label htmlFor="ev-grade" style={label}>Petrol price (J$ per litre)</label>
          {pumpGrades.length > 0 && (
            <select id="ev-grade" style={{ ...input, marginBottom: 8 }} value={selectedGrade?.grade ?? ''} onChange={(e) => setGrade(e.target.value)}>
              {pumpGrades.map((g) => (
                <option key={g.grade} value={g.grade}>
                  {g.grade} — J${fmt(g.pricePerLitre, 2)} (average pump price)
                </option>
              ))}
            </select>
          )}
          <input aria-label="Your own pump price, J$ per litre" style={input} inputMode="decimal" placeholder={pumpGrades.length ? 'Or type the price you pay' : 'Price you pay at the pump'} value={ownPetrol} onChange={(e) => setOwnPetrol(e.target.value.replace(/[^\d.,]/g, ''))} />
          {fuel && pumpGrades.length > 0 && <small style={{ ...muted, fontSize: 12 }}>{fuel.name} — {fuel.source.title}, read {fuel.source.retrievedAt}.</small>}
          {!ownPetrol.trim() && <StaleNote freshness={fuelState.freshness} what="The pump price" />}
        </div>
      </CalcInputs>

      <CalcInputs title="The EV" id="evc-title">
        <SlideField id="ev-kwh" text="EV uses" unit="kWh / 100 km" value={kwhPer100} onChange={setKwhPer100} min={10} max={35} step={0.5} picks={[{ label: 'Small EV, 16', value: 16 }, { label: 'Electric SUV, 21', value: 21 }]} />
        <SlideField id="ev-home" text="Charged at home" unit="%" value={homePct} onChange={setHomePct} min={0} max={100} step={5} />
        {homeShare > 0 && (
          <>
            {tariff ? field('ev-house', 'Your home’s use without the EV (kWh / month)', household, setHousehold, 'From your JPS bill') : null}
            {(!tariff || !household.trim()) && field('ev-hprice', 'Or your home price (J$ per kWh)', homePrice, setHomePrice, tariff ? 'Optional if you entered your kWh' : 'Your bill total ÷ kWh')}
          </>
        )}
        {homeShare < 100 && (
          <div>
            <label htmlFor="ev-op" style={label}>Public charging price (J$ per kWh)</label>
            {chargingPrices.filter(hasKwhPrice).length > 0 && (
              <select id="ev-op" style={{ ...input, marginBottom: 8 }} value={publicOp} onChange={(e) => { setPublicOp(e.target.value); setWhen('std') }}>
                <option value="">Choose an operator…</option>
                {chargingPrices.filter(hasKwhPrice).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data.operator} — {c.data.pricePerKwh != null ? `J$${fmt(c.data.pricePerKwh, 2)}/kWh` : 'time-of-day prices'}
                    {c.data.periods?.length ? ' (varies by time)' : ''}
                  </option>
                ))}
              </select>
            )}
            {op && times.length > 1 && !ownPublic.trim() && (
              <>
                <label htmlFor="ev-when" style={label}>When do you usually charge in public?</label>
                <select id="ev-when" style={{ ...input, marginBottom: 8 }} value={timeChoice?.key} onChange={(e) => setWhen(e.target.value)}>
                  {times.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label} — J${fmt(t.price, 2)}/kWh
                    </option>
                  ))}
                </select>
              </>
            )}
            {op?.data.periods?.length ? <EveningWhy calculatorLink={false} /> : null}
            <input aria-label="Your own public charging price, J$ per kWh" style={input} inputMode="decimal" placeholder="Or type a price" value={ownPublic} onChange={(e) => setOwnPublic(e.target.value.replace(/[^\d.,]/g, ''))} />
          </div>
        )}
        {homeShare > 0 && (
          <CalcAdvanced summary="Have solar? Charge from midday surplus">
            {field('ev-solar', 'Share of home charging from solar surplus (%)', solarPct, setSolarPct, 'e.g. 50 if the car is home at midday')}
            {field('ev-solarv', 'What that surplus is otherwise worth (J$ per kWh)', solarValue, setSolarValue, '0 without a net-billing agreement')}
            <small style={{ ...muted, fontSize: 12 }}>Only surplus counts — power your home would otherwise send to the grid or waste once the battery is full. It needs the car home and plugged in while the sun is up.</small>
          </CalcAdvanced>
        )}
        <CalcAdvanced summary="Compare a hybrid, or the higher purchase price" defaultOpen={!!hybridL.trim() || !!premium.trim()}>
          {field('ev-hyb', 'A hybrid to compare: litres per 100 km', hybridL, setHybridL, 'e.g. 4–5.5 for a hybrid car')}
          {field('ev-prem', 'How much more the EV costs to buy (J$)', premium, setPremium)}
        </CalcAdvanced>
      </CalcInputs>
    </>
  )

  const results = !result.ok ? (
    <CalcResult title="A year of driving">
      <p style={{ ...muted, margin: 0 }}>{result.message}</p>
    </CalcResult>
  ) : (
    <>
      <CalcResult title="A year of driving" testId="ev-result">
        <div className="ke-ev-bars" role="img" aria-label={`Petrol ${money(result.value.petrolPerYear)} a year; EV ${money(result.value.evPerYear)} a year`}>
          {[
            { k: 'Petrol', v: result.value.petrolPerYear, per: result.value.petrolPerKm, cls: 'is-petrol' },
            ...(result.value.hybridPerYear != null ? [{ k: 'Hybrid', v: result.value.hybridPerYear, per: result.value.hybridPerKm ?? 0, cls: 'is-hybrid' }] : []),
            { k: 'Electric', v: result.value.evPerYear, per: result.value.evPerKm, cls: 'is-ev' },
          ].map((b) => (
            <div key={b.k} className="ke-ev-bar">
              <span className="ke-ev-bar__label">{b.k}</span>
              <span className="ke-ev-bar__track">
                <i className={b.cls} style={{ width: `${(b.v / max) * 100}%` }} />
              </span>
              <span className="ke-ev-bar__value">
                {money(b.v)} <small>· J${fmt(b.per, 2)}/km</small>
              </span>
            </div>
          ))}
        </div>
        <p style={{ ...muted, margin: 0 }}>
          The car uses {fmt(result.value.batteryKwhPerYear, 0)} kWh a year; with charging losses that’s {fmt(result.value.homeKwhPerYear + result.value.publicKwhPerYear, 0)} kWh drawn from the grid
          {result.value.homeKwhPerYear > 0 && <> — home charging works out at J${fmt(result.value.homePricePerKwh, 2)} per kWh</>}.
        </p>
      </CalcResult>
      <CalcResult title="Same money, more road" testId="ev-race">
        <MoneyRace
          vehicle={vehicle}
          lanes={[
            { k: 'Petrol', perKm: result.value.petrolPerKm, kind: 'petrol' as const },
            ...(result.value.hybridPerKm ? [{ k: 'Hybrid', perKm: result.value.hybridPerKm, kind: 'hybrid' as const }] : []),
            { k: 'Electric', perKm: result.value.evPerKm, kind: 'ev' as const },
          ].filter((l) => l.perKm > 0)}
        />
      </CalcResult>
      <CalcMeaning>
        <p style={{ fontSize: 16, color: 'var(--ke-ink-strong)' }}>
          {result.value.savingPerYear >= 0 ? (
            <>
              An EV would cost about <strong>{money(result.value.savingPerYear)} less a year</strong> in energy
              {result.value.paybackYears != null && <> — a {money(num(premium) ?? 0)} higher price is earned back in about <strong>{fmt(result.value.paybackYears, 1)} years</strong> of energy savings</>}.
            </>
          ) : (
            <>With these figures, the EV would cost about <strong>{money(-result.value.savingPerYear)} more a year</strong> in energy.</>
          )}
        </p>
        {result.value.hybridPerYear != null && (
          <p data-testid="ev-hybrid-line">
            A hybrid would cost about <strong>{money(result.value.hybridPerYear)}</strong> a year in petrol — {money(result.value.petrolPerYear - result.value.hybridPerYear)} less than the petrol car and {money(Math.abs(result.value.hybridPerYear - result.value.evPerYear))} {result.value.hybridPerYear >= result.value.evPerYear ? 'more' : 'less'} than the EV.
          </p>
        )}
        {result.value.homeCostWithoutSolar > result.value.homeCostPerYear && (
          <p data-testid="ev-solar-line">
            Charging from solar surplus takes home charging from {money(result.value.homeCostWithoutSolar)} to <strong>{money(result.value.homeCostPerYear)}</strong> a year.
          </p>
        )}
        <p style={{ ...muted, fontSize: 13 }}>Energy only — insurance, servicing, tyres and resale are in “Owning it” below.</p>
      </CalcMeaning>
      <CalcReliability r={rel} />
      <CalcWarnings
        items={[
          ...result.warnings,
          ...(op && !ownPublic.trim() && homeShare < 100 && (op.data.sessionFee || op.data.idleFeePerMin)
            ? [`${op.data.operator} also charges ${[op.data.sessionFee ? `J$${fmt(op.data.sessionFee, 0)} per session` : null, op.data.idleFeePerMin ? `J$${fmt(op.data.idleFeePerMin, 2)} a minute if you stay plugged in after charging${op.data.idleGraceMin ? ` (after ${op.data.idleGraceMin} free minutes)` : ''}` : null].filter(Boolean).join(' and ')} — not included in the yearly figure.`]
            : []),
        ]}
      />
      <CalcAssumptions items={result.assumptions.map((a) => a.description)} />
      <CalcWorkings w={workings} />
    </>
  )

  return (
    <>
      <style>{CSS}</style>
      <CalcLayout
        inputs={inputs}
        results={results}
        summary={result.ok ? <>EV {money(result.value.evPerYear)} vs petrol {money(result.value.petrolPerYear)} a year</> : undefined}
        nextSteps={
          <>
            {result.ok && <EvOwnership base={calcInput} result={result.value} />}
            <CalcNextSteps>
              <ol>
                <li>Check whether your home can take a charger, and what it would add to your bill, with the <Link href="/home-charging">home charging planner</Link>.</li>
                <li>See where public chargers are on your usual routes on the <Link href="/energy-map">charging map</Link>.</li>
                <li>Save your car in <Link href="/garage">My Garage</Link> so its figures fill in across the site.</li>
              </ol>
            </CalcNextSteps>
          </>
        }
        actions={
          <CalcActions>
            <Link className="ke-calc-action" href="/home-charging">Plan home charging</Link>
            <Link className="ke-calc-action is-secondary" href="/energy-map">Find a charger</Link>
          </CalcActions>
        }
      />
    </>
  )
}

const CSS = `
.ke-ev-bars{display:grid;gap:12px}
.ke-ev-bar{display:grid;grid-template-columns:80px 1fr auto;gap:12px;align-items:center}
.ke-ev-bar__label{font-weight:600;color:var(--ke-dark-text);font-size:14px}
.ke-ev-bar__track{height:22px;border-radius:6px;background:rgb(var(--ke-fg-rgb) / .04);overflow:hidden}
.ke-ev-bar__track i{display:block;height:100%;border-radius:0 4px 4px 0}
.ke-ev-bar__track i.is-petrol{background:var(--ke-sun-300)}
.ke-ev-bar__track i.is-ev{background:var(--ke-green-400)}
.ke-ev-bar__track i.is-hybrid{background:repeating-linear-gradient(45deg,var(--ke-sun-300) 0 6px,var(--ke-green-400) 6px 12px)}
.ke-ev-table{width:100%;border-collapse:collapse;font-size:13.5px;color:var(--ke-dark-text)}
.ke-ev-table th,.ke-ev-table td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--ke-dark-hairline);font-variant-numeric:tabular-nums;white-space:nowrap}
.ke-ev-table thead th{color:var(--ke-ink-strong);font-weight:600}
.ke-ev-table tr[aria-current=true] th,.ke-ev-table tr[aria-current=true] td{color:var(--ke-ink-strong);font-weight:600}
.ke-ev-table tr.is-total th,.ke-ev-table tr.is-total td{color:var(--ke-ink-strong);font-weight:700}
.ke-ev-bar__value{font-variant-numeric:tabular-nums;color:var(--ke-ink-strong);font-weight:700;font-size:15px;white-space:nowrap}
.ke-ev-bar__value small{font-weight:500;color:var(--ke-dark-text-muted);font-size:12.5px}
@media (max-width:600px){.ke-ev-bar{grid-template-columns:64px 1fr}.ke-ev-bar__value{grid-column:2}}
`

const hasKwhPrice = (c: PublicRecord<'charging_price'>) => c.data.pricePerKwh != null || !!c.data.periods?.length
