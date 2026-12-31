'use client'

import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { label, input, muted, fmt } from '@/app/my-energy/_components/ui'
import { CalcLayout, CalcInputs, CalcAdvanced, CalcResult, CalcMeaning, CalcReliability, CalcWarnings, CalcAssumptions, CalcWorkings, CalcNextSteps, CalcActions } from '@/components/calc/CalcKit'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'
import { buildWorkings } from '@/lib/energy/workings'
import { generatorFuel, type GeneratorResult } from '@/lib/energy/engine/farm'
import { generatorAnnual, type CostLine } from '@/lib/energy/engine/generatorAnnual'
import { useActiveRecord } from '@/lib/refdata/useRefData'
import { LoadNotice, StaleNote } from '@/components/net/LoadNotice'
import Glide from '@/components/motion/Glide'
import LoadPicker from './LoadPicker'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const digits = (v: string) => v.replace(/[^\d.,]/g, '')
const pct = (f: number) => `${Math.round(f * 100)}%`

/** How the fuel figure was read from the manual (audit §19.1e). */
export function methodText(g: GeneratorResult): string {
  const [a, b] = g.between
  switch (g.method) {
    case 'at_figure':
      return `Read straight off the manual’s figure at ${pct(g.loadFraction)} load.`
    case 'interpolated':
      return `Interpolated between the manual’s ${pct(a)} and ${pct(b)} load figures (a straight line between them).`
    case 'below_lowest':
      return `Below the lowest manual figure (${pct(a)} load) — that figure is used, so fuel use is an upper bound.`
    case 'above_highest':
      return `Extrapolated beyond the highest manual figure (${pct(b ?? a)} load) — less certain than a reading inside the manual’s range.`
    case 'single_figure':
      return `From the manual’s single figure at ${pct(a)} load (your load is within 10 points of it).`
  }
}

/**
 * Generator fuel use, runtime per tank and cost, from the manual's own
 * figures — plus a year of running it (only the costs entered) and how a
 * battery or a generator + battery hybrid would compare.
 */
export default function GeneratorCalc() {
  const fuelState = useActiveRecord('fuel_price', 'pump_average')
  const fuel = fuelState.record
  const grades = fuel && fuel.data.basis === 'pump_average' ? fuel.data.grades : []
  const [rated, setRated] = useState('')
  const [load, setLoad] = useState('')
  const [half, setHalf] = useState('')
  const [full, setFull] = useState('')
  const [tank, setTank] = useState('')
  const [grade, setGrade] = useState('')
  const [ownPrice, setOwnPrice] = useState('')
  // How it's used
  const [useMode, setUseMode] = useState<'backup' | 'daily'>('backup')
  const [hours, setHours] = useState('')
  const [outages, setOutages] = useState('')
  const [varies, setVaries] = useState(false)
  const [steps, setSteps] = useState<{ kw: string; h: string }[]>([{ kw: '', h: '' }, { kw: '', h: '' }])
  // Costs (optional)
  const [svcHours, setSvcHours] = useState('')
  const [svcCost, setSvcCost] = useState('')
  const [maint, setMaint] = useState('')
  const [buy, setBuy] = useState('')
  const [life, setLife] = useState('')
  // Compare (optional)
  const [grid, setGrid] = useState('')
  const [batt, setBatt] = useState('')
  const [battLife, setBattLife] = useState('')

  const gradePrice = grades.find((g) => g.grade === grade)?.pricePerLitre
  const price = num(ownPrice) ?? gradePrice
  const points = [...(num(half) ? [{ loadFraction: 0.5, litresPerHour: num(half)! }] : []), ...(num(full) ? [{ loadFraction: 1, litresPerHour: num(full)! }] : [])]

  const r = useMemo(
    () => generatorFuel({ ratedKw: num(rated) ?? 0, averageLoadKw: num(load) ?? 0, points, tankLitres: num(tank), fuelPricePerL: price }),
    [rated, load, half, full, tank, price], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const runsPerYear = useMode === 'daily' ? 365 : (num(outages) ?? 0) * 12
  const loadSteps = varies ? steps.map((s) => ({ kw: num(s.kw) ?? 0, hours: num(s.h) ?? 0 })) : [{ kw: num(load) ?? 0, hours: num(hours) ?? 0 }]
  const a = useMemo(
    () =>
      generatorAnnual({
        ratedKw: num(rated) ?? 0,
        points,
        steps: loadSteps,
        runsPerYear,
        fuelPricePerL: price,
        serviceIntervalHours: num(svcHours),
        costPerService: num(svcCost),
        otherMaintenancePerYear: num(maint),
        purchasePrice: num(buy),
        lifeHours: num(life),
        gridPricePerKwh: num(grid),
        batteryPrice: num(batt),
        batteryLifeYears: num(battLife),
      }),
    [rated, half, full, JSON.stringify(loadSteps), runsPerYear, price, svcHours, svcCost, maint, buy, life, grid, batt, battLife], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const f = (id: string, t: string, v: string, set: (s: string) => void, hint?: string) => (
    <div>
      <label htmlFor={id} style={label}>{t}</label>
      <input id={id} style={input} inputMode="decimal" placeholder={hint} value={v} onChange={(e) => set(digits(e.target.value))} />
    </div>
  )
  const money = (n: number | null) => (n == null ? '—' : `J$${fmt(n, 0)}`)
  const line = (c: CostLine) => [c.fuel, c.servicing, c.maintenance, c.wear, c.battery, c.grid]
  const yearAsked = !!(hours || outages || varies)

  // Where each input came from (audit §23.4). Nothing here is filled in by default.
  const sourced: SourcedInput[] = [
    ...(rated.trim() ? [{ label: 'Rated output', value: `${rated} kW`, source: 'entered' as const }] : []),
    ...(!varies && load.trim() ? [{ label: 'Average load', value: `${load} kW`, source: 'entered' as const }] : []),
    ...(num(half) ? [{ label: 'Manual fuel use at half load', value: `${half} L an hour`, source: 'entered' as const }] : []),
    ...(num(full) ? [{ label: 'Manual fuel use at full load', value: `${full} L an hour`, source: 'entered' as const }] : []),
    ...(num(tank) ? [{ label: 'Tank size', value: `${tank} L`, source: 'entered' as const }] : []),
    ...(ownPrice.trim()
      ? [{ label: 'Fuel price', value: `J$${ownPrice} a litre`, source: 'entered' as const }]
      : gradePrice != null
        ? [{ label: 'Fuel price', value: `J$${fmt(gradePrice, 2)} a litre (${grade})`, source: 'reference' as const }]
        : []),
    ...(yearAsked && hours.trim() && !varies ? [{ label: 'Hours per run', value: `${hours} h`, source: 'entered' as const }] : []),
    ...(yearAsked && varies ? steps.filter((x) => num(x.kw) && num(x.h)).map((x, k) => ({ label: `Load step ${k + 1}`, value: `${x.kw} kW for ${x.h} h`, source: 'entered' as const })) : []),
    ...(yearAsked ? [{ label: 'Runs a year', value: useMode === 'daily' ? 'every day (365)' : `${outages || 0} outages a month × 12`, source: 'entered' as const }] : []),
    ...(num(svcHours) && num(svcCost) ? [{ label: 'Servicing', value: `J$${svcCost} every ${svcHours} h`, source: 'entered' as const }] : []),
    ...(num(maint) ? [{ label: 'Other maintenance', value: `J$${maint} a year`, source: 'entered' as const }] : []),
    ...(num(buy) && num(life) ? [{ label: 'Purchase price and life', value: `J$${buy} over ${life} running hours`, source: 'entered' as const }] : []),
    ...(num(grid) ? [{ label: 'Grid price', value: `J$${grid} per kWh`, source: 'entered' as const }] : []),
    ...(num(batt) && num(battLife) ? [{ label: 'Battery quote', value: `J$${batt} over ${battLife} years`, source: 'entered' as const }] : []),
  ]
  const warnings = [...(r.ok && !varies ? r.warnings : []), ...(yearAsked && a.ok ? a.warnings : [])]
  const rel = reliability(sourced, warnings.length)
  const workings = buildWorkings({
    method: [
      'Load share = average load ÷ rated output.',
      r.ok && !varies ? `Fuel an hour: ${methodText(r.value)}` : 'Fuel an hour is read from the manual’s own litres-per-hour figures at that load share (a straight line between them).',
      'Runtime per tank = tank litres ÷ litres an hour. Cost an hour = litres an hour × fuel price.',
      'Cost per kWh = cost an hour ÷ the kW the load draws.',
      yearAsked ? 'A year = hours per run × runs a year. Servicing, maintenance and wear (purchase price ÷ life hours) are added only where you entered them.' : '',
      yearAsked ? 'Battery: the same kWh recharged from the grid after each outage, with round-trip losses; its own cost only from a quote you enter. Hybrid: the battery runs the load and the generator only recharges it at its most fuel-efficient manual figure.' : '',
    ],
    inputs: sourced,
    sources: [!ownPrice.trim() && gradePrice != null && fuel && { name: fuel.name, publisher: fuel.source.title, date: fuel.source.retrievedAt, url: fuel.source.url ?? undefined }],
    assumptions: [...(r.ok && !varies ? r.assumptions.map((x) => x.description) : []), ...(yearAsked && a.ok ? a.assumptions.map((x) => x.description) : [])],
  })
  const gridPrice = num(grid)
  const perKwh = yearAsked && a.ok ? a.value.costPerKwh : r.ok ? r.value.costPerKwh : null

  const inputs = (
    <>
      <CalcInputs title="Your generator" id="gen-title">
        <p style={{ ...muted, margin: 0 }}>Use the fuel figures from your generator’s manual or spec sheet — usually litres per hour at ½ load and full load.</p>
        <div className="ke-bt-fields">
          {f('gen-rated', 'Rated output (kW)', rated, setRated, 'e.g. 5.5')}
          {!varies && f('gen-load', 'Average load you’ll run (kW)', load, setLoad, 'e.g. 3')}
          {f('gen-half', 'Fuel at ½ load (L/h)', half, setHalf, 'From the manual')}
          {f('gen-full', 'Fuel at full load (L/h)', full, setFull, 'From the manual')}
          {f('gen-tank', 'Tank size (L)', tank, setTank, 'Optional')}
          <div>
            <label htmlFor="gen-fuel" style={label}>Fuel price (J$ per litre)</label>
            {grades.length > 0 && (
              <select id="gen-fuel" style={{ ...input, marginBottom: 6 }} value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">Choose a fuel…</option>
                {grades.map((g) => (
                  <option key={g.grade} value={g.grade}>
                    {g.grade} — J${fmt(g.pricePerLitre, 2)} (average pump price)
                  </option>
                ))}
              </select>
            )}
            <input aria-label="Your own fuel price, J$ per litre" style={input} inputMode="decimal" placeholder={grades.length ? 'Or type your price' : 'Price you pay (optional)'} value={ownPrice} onChange={(e) => setOwnPrice(digits(e.target.value))} />
            {!ownPrice.trim() && (
              <>
                <LoadNotice status={fuelState.status} failure={fuelState.failure} what="average pump prices" onRetry={fuelState.retry} quietLoading compact empty="No approved pump prices are on record yet — type the price you pay." testId="gen-fuel-state" />
                {grade && <StaleNote freshness={fuelState.freshness} what="The pump price" />}
              </>
            )}
          </div>
        </div>
        {!varies && (
          <details className="ke-bt-more">
            <summary>Don’t know your load? Tap what you run</summary>
            <div style={{ marginTop: 10 }}><LoadPicker onUse={setLoad} /></div>
          </details>
        )}
        <div data-testid="gen-year">
          <CalcAdvanced summary="A year of running it — and how a battery compares" defaultOpen={yearAsked}>
            <div role="radiogroup" aria-label="How it’s used" className="ke-bt-seg">
              <Glide />
              {(
                [
                  ['backup', 'Backup for outages'],
                  ['daily', 'Runs every day'],
                ] as const
              ).map(([k, t]) => (
                <button key={k} type="button" role="radio" aria-checked={useMode === k} onClick={() => setUseMode(k)}>{t}</button>
              ))}
            </div>
            <div className="ke-bt-fields">
              {useMode === 'backup' && f('gen-outages', 'Outages a month', outages, setOutages, 'e.g. 4')}
              {!varies && f('gen-hours', useMode === 'daily' ? 'Hours it runs a day' : 'Hours it runs each outage', hours, setHours, 'e.g. 8')}
            </div>
            <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={varies} onChange={(e) => setVaries(e.target.checked)} data-testid="gen-varies" /> The load changes through the {useMode === 'daily' ? 'day' : 'outage'}
            </label>
            {varies && (
              <div style={{ display: 'grid', gap: 6 }} data-testid="gen-steps">
                {steps.map((s, k) => (
                  <div key={k} className="ke-bt-step">
                    <input aria-label={`Period ${k + 1} load, kW`} style={input} inputMode="decimal" placeholder="kW" value={s.kw} onChange={(e) => setSteps((xs) => xs.map((x, j) => (j === k ? { ...x, kw: digits(e.target.value) } : x)))} />
                    <span style={muted}>kW for</span>
                    <input aria-label={`Period ${k + 1} hours`} style={input} inputMode="decimal" placeholder="hours" value={s.h} onChange={(e) => setSteps((xs) => xs.map((x, j) => (j === k ? { ...x, h: digits(e.target.value) } : x)))} />
                    <span style={muted}>h</span>
                    <button type="button" className="ke-bt-icon" aria-label={`Remove period ${k + 1}`} onClick={() => setSteps((xs) => (xs.length > 1 ? xs.filter((_, j) => j !== k) : xs))}><Trash2 size={14} aria-hidden /></button>
                  </div>
                ))}
                {steps.length < 6 && (
                  <button type="button" className="ke-bt-link" onClick={() => setSteps((xs) => [...xs, { kw: '', h: '' }])}><Plus size={14} aria-hidden /> Add a period</button>
                )}
              </div>
            )}
            <fieldset className="ke-bt-group">
              <legend>Running costs (optional — only what you enter is counted)</legend>
              <div className="ke-bt-fields">
                {f('gen-svch', 'Service every (running hours)', svcHours, setSvcHours, 'From the manual, e.g. 100')}
                {f('gen-svcc', 'Oil & service cost each time (J$)', svcCost, setSvcCost, 'Oil, filter, labour')}
                {f('gen-maint', 'Other maintenance a year (J$)', maint, setMaint, 'Repairs, plugs, battery')}
                {f('gen-buy', 'Price paid (J$)', buy, setBuy, 'For wear')}
                {f('gen-life', 'Expected life (running hours)', life, setLife, 'From the maker or dealer')}
              </div>
            </fieldset>
            <fieldset className="ke-bt-group">
              <legend>Compare with a battery (optional)</legend>
              <div className="ke-bt-fields">
                {f('gen-grid', 'Grid price to recharge it (J$/kWh)', grid, setGrid, 'From your bill')}
                {f('gen-batt', 'Battery system quote (J$)', batt, setBatt, 'Battery + inverter')}
                {f('gen-battlife', 'Battery life (years)', battLife, setBattLife, 'From the warranty')}
              </div>
            </fieldset>
          </CalcAdvanced>
        </div>
      </CalcInputs>
    </>
  )

  const results = (
    <>
      {!varies && (
        <CalcResult title="Each hour it runs">
          {!r.ok ? (
            <p style={{ ...muted, margin: 0 }}>{r.message}</p>
          ) : (
            <>
              <div className="ke-bt-tiles">
                <div><span>Fuel use</span><strong>{r.value.atLeast ? 'up to ' : ''}{fmt(r.value.litresPerHour, 2)} L/h</strong><small>at {pct(r.value.loadFraction)} of rated output</small></div>
                {r.value.hoursPerTank != null && <div><span>Runtime per tank</span><strong>{r.value.atLeast ? 'at least ' : ''}{fmt(r.value.hoursPerTank, 1)} h</strong></div>}
                {r.value.costPerHour != null && <div><span>Fuel cost</span><strong>J${fmt(r.value.costPerHour, 0)}/h</strong><small>J${fmt(r.value.costPerHour * 24, 0)} a day if run non-stop</small></div>}
                {r.value.costPerKwh != null && <div><span>Fuel cost per kWh</span><strong>J${fmt(r.value.costPerKwh, 2)}</strong><small>fuel only</small></div>}
              </div>
              <p className="ke-bt-method" data-testid="gen-method" data-method={r.value.method}>{methodText(r.value)}</p>
            </>
          )}
        </CalcResult>
      )}
      {yearAsked && (
        <CalcResult title="A year of running it" testId="gen-annual">
          {!a.ok ? (
            <p style={{ ...muted, margin: 0 }}>{a.message}</p>
          ) : (
            <div className="ke-bt-tiles">
              <div><span>Running hours a year</span><strong>{fmt(a.value.runHoursPerYear, 0)} h</strong><small>{fmt(a.value.kwhPerYear, 0)} kWh delivered</small></div>
              <div><span>Fuel a year</span><strong>{a.value.atLeast ? 'up to ' : ''}{fmt(a.value.litresPerYear, 0)} L</strong>{a.value.generator.fuel != null && <small>J${fmt(a.value.generator.fuel, 0)}</small>}</div>
              <div><span>Known cost a year</span><strong data-testid="gen-total">J${fmt(a.value.generator.known, 0)}</strong>{a.value.costPerKwh != null && <small>J${fmt(a.value.costPerKwh, 2)} per kWh</small>}</div>
            </div>
          )}
        </CalcResult>
      )}
      {perKwh != null && (
        <CalcMeaning>
          <p>
            Every kWh this generator delivers costs about <strong>J${fmt(perKwh, 2)}</strong>{yearAsked && a.ok ? ' (fuel plus the running costs you entered)' : ' in fuel alone'}.
            {gridPrice
              ? perKwh > gridPrice
                ? <> That is {fmt(perKwh / gridPrice, 1)}× the J${fmt(gridPrice, 2)} grid price you entered, so it pays to keep generator hours for real outages.</>
                : <> That is below the J${fmt(gridPrice, 2)} grid price you entered — check the servicing and wear costs are included before relying on it.</>
              : <> Compare it with the price per kWh on your JPS bill (bill total ÷ kWh used).</>}
          </p>
        </CalcMeaning>
      )}
      {sourced.length > 0 && <CalcReliability r={rel} />}
      <CalcWarnings items={warnings} />
      {yearAsked && a.ok && (
        <CalcAssumptions
          items={[
            ...a.assumptions.map((x) => x.description),
            'Totals add only the costs you entered — compare rows only on the columns both have.',
            `The battery row assumes the grid is back between outages to recharge it${useMode === 'daily' ? '; if you run every day because there’s no grid, only the hybrid applies' : ''}.`,
          ]}
        />
      )}
      {((r.ok && !varies) || (yearAsked && a.ok)) && <CalcWorkings w={workings} />}
    </>
  )

  const detail =
    yearAsked && a.ok ? (
      <section className="ke-calc-panel ke-calc-result" aria-label="Generator, battery and hybrid compared">
        <p className="ke-calc-eyebrow">How a battery compares</p>
        {varies && (
          <ul style={{ ...muted, fontSize: 13, margin: 0, paddingLeft: 18 }} data-testid="gen-step-methods">
            {a.value.steps.map((s, k) => (
              <li key={k}>{fmt(s.kw, 1)} kW for {fmt(s.hours, 1)} h: {fmt(s.fuel.litresPerHour, 2)} L/h — {methodText(s.fuel)}</li>
            ))}
          </ul>
        )}
        <div style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label="Yearly cost comparison table">
          <table className="ke-bt-table" data-testid="gen-compare">
            <thead>
              <tr>
                <th scope="col">A year of</th>
                <th scope="col">Fuel</th>
                <th scope="col">Servicing</th>
                <th scope="col">Maintenance</th>
                <th scope="col">Wear</th>
                <th scope="col">Battery</th>
                <th scope="col">Grid</th>
                <th scope="col">Known total</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Generator only', a.value.generator, `${fmt(a.value.runHoursPerYear, 0)} h running`],
                  ['Battery, recharged from the grid', a.value.battery.cost, `needs about ${fmt(a.value.battery.usableKwh, 1)} kWh usable and ${fmt(a.value.battery.peakKw, 1)} kW output`],
                  ['Hybrid: battery + generator charging it', a.value.hybrid.cost, `generator ${fmt(a.value.hybrid.genHoursPerYear, 0)} h at ${pct(a.value.hybrid.chargeLoadFraction)} load, ${fmt(a.value.hybrid.litresPerYear, 0)} L`],
                ] as const
              ).map(([name, c, note]) => (
                <tr key={name}>
                  <th scope="row">{name}<small>{note}</small></th>
                  {line(c).map((v, k) => <td key={k}>{money(v)}</td>)}
                  <td><strong>J${fmt(c.known, 0)}</strong>{c.missing.length > 0 && <small>not included: {c.missing.join(', ')}</small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    ) : null

  return (
    <CalcLayout
      inputs={inputs}
      results={results}
      detail={detail}
      summary={r.ok && !varies ? <>{fmt(r.value.litresPerHour, 2)} L/h{r.value.costPerHour != null ? ` · J$${fmt(r.value.costPerHour, 0)} an hour` : ''}</> : yearAsked && a.ok ? <>J${fmt(a.value.generator.known, 0)} a year (known costs)</> : undefined}
      nextSteps={
        <CalcNextSteps>
          <ul>
            <li>Fuel storage: keep fuel in approved containers away from the house and rotate it — petrol goes stale in a few months unless stabilised, so a big store for a rare outage can cost more than it saves.</li>
            <li>Never run a generator indoors, in a garage or near open windows — exhaust carbon monoxide kills.</li>
            <li>Thinking about a battery instead? Check what it would run and for how long with the <Link href="/storm-ready">backup runtime check</Link>.</li>
          </ul>
        </CalcNextSteps>
      }
      actions={
        <CalcActions>
          <Link className="ke-calc-action" href="/book">Book a site visit</Link>
          <Link className="ke-calc-action is-secondary" href="/shop">See batteries and inverters</Link>
        </CalcActions>
      }
    />
  )
}
