'use client'

import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, serverMessage, type FailureKind } from '@/lib/net/loadState'
import { useEffect, useMemo, useState } from 'react'
import { card, label, input, muted, h2, fmt } from '@/app/my-energy/_components/ui'
import { PARISHES } from '@/lib/map/parishes'
import { designScenarios, designTiers, type SystemDesign, type SystemDesignInput } from '@/lib/energy/engine/systemDesign'
import { estimateSavings, type TariffVersion } from '@/lib/energy/engine'
import { installPriceRange, type InstallPriceRates } from '@/lib/energy/engine/installPrice'

/**
 * The designer's second half (audit §10): what the system does on different
 * kinds of day, month by month against your use, what set each component's
 * size, and three configurations to choose between. Sun data is PVGIS for
 * the chosen parish; anything assumed says so.
 */

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTH_DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const KEY = 'ke-solar-design-parish'
const pct = (v: number) => `${Math.round(v * 100)}%`

export default function DesignInsights({
  d,
  input: base,
  essentialsNightWh,
  peakW,
  tariff,
  priceRates,
}: {
  d: SystemDesign
  input: SystemDesignInput
  essentialsNightWh: number
  peakW: number
  tariff: TariffVersion | null
  priceRates: InstallPriceRates | null
}) {
  const [parish, setParish] = useState('')
  const [monthly, setMonthly] = useState<number[] | null>(null)
  const [sunState, setSunState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [sunKind, setSunKind] = useState<FailureKind | null>(null)
  const [sunAttempt, setSunAttempt] = useState(0)
  const [attribution, setAttribution] = useState<string | null>(null)
  useEffect(() => {
    try { setParish(localStorage.getItem(KEY) ?? '') } catch { /* storage unavailable */ }
  }, [])
  useEffect(() => {
    const p = PARISHES.find((x) => x.id === parish)
    if (!p) { setMonthly(null); return }
    try { localStorage.setItem(KEY, parish) } catch { /* storage unavailable */ }
    setSunState('loading')
    // A typical roof: 15° tilt facing south, PVGIS's standard 14% system loss.
    fetchJson<{ yield: { monthly: number[] }; attribution: string }>(`/api/solar/yield?lat=${p.center.lat}&lng=${p.center.lng}&tilt=15&aspect=0&loss=14`, { timeoutMs: 25_000 })
      .then((j) => { setMonthly(j.yield.monthly); setAttribution(j.attribution); setSunState('idle') })
      .catch((e) => { setMonthly(null); setSunKind(classifyFailure(e, navigator.onLine !== false)); setSunState('error') })
  }, [parish, sunAttempt])

  const nightWh = base.nightWh ?? base.dailyWh * 0.5
  const storageWh = base.storageWh ?? nightWh
  const scenarios = useMemo(() => designScenarios(d, { dailyWh: base.dailyWh, nightWh, storageWh, monthlyKwhPerKwp: monthly }), [d, base.dailyWh, nightWh, storageWh, monthly])
  const tiers = useMemo(() => designTiers(base, Math.min(essentialsNightWh, nightWh || essentialsNightWh)), [base, essentialsNightWh, nightWh])

  const genMonthly = monthly ? monthly.map((m) => m * d.array.kwp) : MONTH_DAYS.map((days) => (d.array.expectedDailyWh * days) / 1000)
  const useMonthly = MONTH_DAYS.map((days) => (base.dailyWh * days) / 1000)
  const max = Math.max(...genMonthly, ...useMonthly, 1)
  const [hover, setHover] = useState<number | null>(null)

  const money = (v: number) => `J$${fmt(Math.round(v / 1000) * 1000, 0)}`
  const onDate = new Date().toISOString().slice(0, 10)

  return (
    <div className="ke-di" style={{ display: 'grid', gap: 18, marginTop: 22 }}>
      <style>{CSS}</style>
      <section style={card} aria-labelledby="di-sun">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <div>
            <h2 id="di-sun" style={h2}>Different days, different results</h2>
            <p style={{ ...muted, margin: '4px 0 0' }}>“Average day” is only one day. Here’s the same system on the days that matter.</p>
          </div>
          <div style={{ minWidth: 220 }}>
            <label htmlFor="di-parish" style={label}>Your parish (for sun data)</label>
            <select id="di-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
              <option value="">Choose…</option>
              {PARISHES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>
        {sunState === 'loading' && <p role="status" style={{ ...muted, fontSize: 13 }}>Fetching sun data…</p>}
        {sunState === 'error' && <LoadNotice status={sunKind === 'offline' ? 'offline' : 'failed'} failure={sunKind} what="month-by-month sun data (PVGIS)" then="The month rows need it; the rest uses design sun hours." onRetry={() => setSunAttempt((a) => a + 1)} compact testId="di-sun-state" />}
        <table className="ke-di-table" data-testid="design-scenarios">
          <thead><tr><th scope="col">Day</th><th scope="col">Panels make</th><th scope="col">You use</th><th scope="col">From the sun</th><th scope="col">From JPS</th><th scope="col">Left over</th></tr></thead>
          <tbody>
            {scenarios.map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.label}{s.assumed && <span className="ke-di-ass"> · assumption</span>}<small>{s.note}</small></th>
                {s.cover ? (
                  <>
                    <td>{fmt(s.cover.productionWh / 1000, 1)} kWh</td>
                    <td>{fmt(s.cover.useWh / 1000, 1)} kWh</td>
                    <td><strong>{pct(s.cover.share)}</strong></td>
                    <td>{fmt(s.cover.gridWh / 1000, 1)} kWh</td>
                    <td data-testid={`surplus-${s.id}`}>{s.cover.surplusWh >= 50 ? `${fmt(s.cover.surplusWh / 1000, 1)} kWh` : '—'}</td>
                  </>
                ) : (
                  <td colSpan={5} className="ke-di-na">{s.id === 'outage' ? '' : 'Needs your parish'}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {scenarios.some((s) => (s.cover?.surplusWh ?? 0) >= 50) && (
          <p style={{ ...muted, fontSize: 12.5, margin: 0 }} data-testid="surplus-note">
            <strong>Left over</strong> is what the panels make that your home can’t use at the time, even after{d.battery ? ' filling the battery' : ' daytime use'}. It isn’t a saving: under a JPS net-billing agreement it’s exported for a credit; without one the inverter throttles it. “From the sun” counts only what you actually use.
          </p>
        )}
        {(d.solarShare >= 0.995 || (scenarios.find((x) => x.id === 'average')?.cover?.share ?? 0) >= 0.995) && (
          <p className="ke-di-callout" data-testid="full-cover-qualified">
            “100% of your use” is on an <strong>average</strong> day. {(() => { const low = scenarios.find((s) => s.id === 'lowest_month')?.cover; const oc = scenarios.find((s) => s.id === 'overcast')?.cover; const lowText = low ? (low.share >= 0.995 ? 'Even the cloudiest month averages about 100%' : `In the cloudiest month it’s about ${pct(low.share)}`) : 'In cloudier months it’s lower'; return `${lowText}${oc ? `, but a heavily overcast day gives about ${pct(oc.share)}` : ''}. You still need JPS (or a bigger battery) for those days.` })()}
          </p>
        )}

        <h3 style={{ ...h2, fontSize: 17, marginTop: 18 }}>Month by month</h3>
        <p style={{ ...muted, margin: '2px 0 8px', fontSize: 13 }}>
          {monthly ? `Panel output from PVGIS for ${PARISHES.find((p) => p.id === parish)?.name} (15° tilt, facing south) against your use.` : 'Choose your parish to see real monthly sun data — until then every month uses the design sun hours.'}
        </p>
        <div className="ke-di-legend" aria-hidden><span><i className="g" /> Solar output</span><span><i className="u" /> Your use</span></div>
        <div className="ke-di-chart" role="img" aria-label="Monthly solar output compared with your use; a table follows." data-testid="monthly-chart">
          {MONTHS.map((m, k) => (
            <div key={k} className="ke-di-col" onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(k)} onBlur={() => setHover(null)} tabIndex={0}>
              <div className="ke-di-bars">
                <span className="g" style={{ height: `${(genMonthly[k] / max) * 100}%` }} />
                <span className="u" style={{ height: `${(useMonthly[k] / max) * 100}%` }} />
              </div>
              <span className="ke-di-m">{m}</span>
              {hover === k && (
                <div className="ke-di-tip" role="tooltip">
                  <strong>{MONTH_LONG[k]}</strong>
                  <span>Solar {fmt(genMonthly[k], 0)} kWh</span>
                  <span>Use {fmt(useMonthly[k], 0)} kWh</span>
                </div>
              )}
            </div>
          ))}
        </div>
        <details style={{ marginTop: 8 }}>
          <summary style={{ cursor: 'pointer', ...muted, fontSize: 13 }}>Show as a table</summary>
          <table className="ke-di-table"><thead><tr><th scope="col">Month</th><th scope="col">Solar kWh</th><th scope="col">Use kWh</th></tr></thead>
            <tbody>{MONTH_LONG.map((m, k) => <tr key={m}><th scope="row">{m}</th><td>{fmt(genMonthly[k], 0)}</td><td>{fmt(useMonthly[k], 0)}</td></tr>)}</tbody>
          </table>
        </details>
        {attribution && <p style={{ ...muted, fontSize: 11.5, margin: '6px 0 0' }}>{attribution}</p>}
      </section>

      <section style={card} aria-labelledby="di-sizes" data-testid="what-set-size">
        <h2 id="di-sizes" style={h2}>What set each size</h2>
        <div className="ke-di-three">
          <div><h3>Panels — {fmt(d.array.kwp, 2)} kW</h3><p>Set by how much energy you use in a day ({fmt(base.dailyWh / 1000, 1)} kWh) divided by the sun hours and system losses. More use or fewer sun hours means more panels.</p></div>
          <div><h3>Inverter — {d.inverter.sizeKw ? `${d.inverter.sizeKw} kW` : 'needs your peak'}</h3><p>{d.type === 'grid_tied' ? 'Set by the panels: a grid-tie inverter can be up to 20% smaller than the array.' : `Set by the most power you use at once (${fmt(peakW, 0)} W) plus 25% headroom — not by your daily energy. Motor starts (pumps, compressors) must also fit its surge.`}</p></div>
          <div><h3>Battery — {d.battery ? `${fmt(d.battery.nameplateWh / 1000, 1)} kWh` : 'none'}</h3><p>{d.battery ? `Set by the energy it must carry after dark (${fmt(storageWh / 1000, 1)} kWh), allowing for the usable share and losses. It doesn’t change how much the panels make.` : 'A grid-tied system has no battery, so it gives no power when JPS is off.'}</p></div>
        </div>
      </section>

      {tiers.ok && (
        <section style={card} aria-labelledby="di-tiers" data-testid="design-tiers">
          <h2 id="di-tiers" style={h2}>Three ways to do it</h2>
          <p style={{ ...muted, margin: '4px 0 12px' }}>Estimates to compare options. Any system needs a site survey and a technical review before it’s ready to install.</p>
          <div className="ke-di-tiers">
            {tiers.value.map((t) => {
              const v = t.design
              const batteryKwh = v.battery ? (v.battery.nameplateWh * 0.9) / 1000 : 0
              const annual = monthly ? monthly.reduce((a, m) => a + m, 0) * v.array.kwp : (v.array.expectedDailyWh * 365.25) / 1000
              const monthlyGen = monthly ? monthly.map((m) => m * v.array.kwp) : MONTH_DAYS.map((days) => (v.array.expectedDailyWh * days) / 1000)
              const sav = tariff ? estimateSavings(tariff, { kwp: v.array.kwp, annualKwh: { low: annual * 0.9, base: annual, high: annual * 1.1 }, monthlyKwh: monthlyGen }, [(base.dailyWh * 365.25) / 12 / 1000], 1 - t.gridDependence, onDate) : null
              const price = priceRates ? installPriceRange({ kwp: v.array.kwp, rates: priceRates, batteryKwh: batteryKwh || undefined }) : null
              return (
                <article key={t.id} className={`ke-di-tier${t.id === 'balanced' ? ' is-mid' : ''}`} data-testid={`tier-${t.id}`}>
                  <h3>{t.label}</h3>
                  <p className="ke-di-intent">{t.intent}</p>
                  <dl>
                    <dt>Equipment</dt><dd>{v.array.modules} × {v.array.moduleWatts} W panels ({fmt(v.array.kwp, 2)} kW) · {v.inverter.sizeKw ? `${v.inverter.sizeKw} kW inverter` : 'inverter needs your peak'} · {v.battery ? `${fmt(v.battery.nameplateWh / 1000, 1)} kWh battery` : 'no battery'}</dd>
                    <dt>Makes</dt><dd>≈{fmt(annual, 0)} kWh a year</dd>
                    <dt>Still from JPS</dt><dd>{pct(t.gridDependence)} of your use on an average day</dd>
                    <dt>Backup</dt><dd>{t.backupWh ? `${fmt(t.backupWh / 1000, 1)} kWh of night use from a full battery${t.id === 'resilient' ? ' (two nights’ worth)' : ''}` : 'None in an outage'}</dd>
                    <dt>Price</dt><dd>{price?.ok ? `${money(price.value.total.low)} – ${money(price.value.total.high)}` : 'On survey — published prices aren’t approved yet'}</dd>
                    <dt>Bill saving</dt><dd>{sav?.ok ? `≈${money(sav.value.annualDaytime / 12)}+ a month` : 'Needs the approved tariff'}</dd>
                    <dt>Room to grow</dt><dd>{t.expansionPanels != null ? (t.expansionPanels > 0 ? `About ${t.expansionPanels} more panel${t.expansionPanels === 1 ? '' : 's'} on this inverter` : 'Inverter is full — growing means another inverter') : '—'}</dd>
                  </dl>
                  {t.warnings.length > 0 && <ul className="ke-di-limits">{t.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                </article>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

const CSS = `
.ke-di-table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13.5px}
.ke-di-table th,.ke-di-table td{padding:9px 8px;border-bottom:1px solid var(--ke-dark-hairline);text-align:left;vertical-align:top;color:var(--ke-dark-text)}
.ke-di-table thead th{font-size:12px;color:var(--ke-dark-text-muted);font-weight:600}
.ke-di-table tbody th{font-weight:600;color:var(--ke-ink-strong);width:42%}
.ke-di-table small{display:block;font-weight:400;font-size:12px;color:var(--ke-dark-text-muted);margin-top:2px;line-height:1.45}
.ke-di-table td{font-variant-numeric:tabular-nums;white-space:nowrap}
.ke-di-na{color:var(--ke-dark-text-muted);font-style:italic;white-space:normal!important}
.ke-di-ass{font-weight:400;font-size:11.5px;color:var(--ke-amber-text)}
.ke-di-callout{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:rgba(246,198,107,.08);border:1px solid rgba(246,198,107,.3);font-size:13.5px;color:var(--ke-dark-text)}
.ke-di-legend{display:flex;gap:16px;font-size:12.5px;color:var(--ke-dark-text-muted)}
.ke-di-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.ke-di-legend i.g,.ke-di-bars .g{background:var(--ke-green-400)}
.ke-di-legend i.u,.ke-di-bars .u{background:#8fa3b8}
.ke-di-chart{display:grid;grid-template-columns:repeat(12,1fr);gap:6px;height:170px;margin-top:8px;align-items:end}
.ke-di-col{position:relative;display:grid;grid-template-rows:1fr auto;height:100%;outline:none}
.ke-di-col:focus-visible{outline:2px solid var(--ke-green-400);border-radius:6px}
.ke-di-bars{display:flex;gap:2px;align-items:flex-end;height:100%}
.ke-di-bars span{flex:1;border-radius:4px 4px 0 0;min-height:2px}
.ke-di-m{text-align:center;font-size:11px;color:var(--ke-dark-text-muted);margin-top:4px}
.ke-di-tip{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);z-index:2;display:grid;gap:2px;padding:8px 10px;border-radius:10px;background:var(--ke-dark-deep);border:1px solid var(--ke-dark-hairline);font-size:12px;white-space:nowrap;color:var(--ke-dark-text)}
.ke-di-three{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:10px}
.ke-di-three>div{padding:12px 14px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .03);border:1px solid var(--ke-dark-hairline)}
.ke-di-three h3{margin:0 0 6px;font-size:15px;color:var(--ke-ink-strong)}
.ke-di-three p{margin:0;font-size:13px;color:var(--ke-dark-text-muted);line-height:1.5}
.ke-di-tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:12px}
.ke-di-tier{padding:16px;border-radius:16px;border:1px solid var(--ke-dark-hairline);background:rgb(var(--ke-fg-rgb) / .03)}
.ke-di-tier.is-mid{border-color:var(--ke-green-400)}
.ke-di-tier h3{margin:0;font-size:18px;color:var(--ke-ink-strong);font-family:var(--font-display)}
.ke-di-intent{margin:4px 0 10px;font-size:13px;color:var(--ke-dark-text-muted);line-height:1.5}
.ke-di-tier dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 10px;font-size:13px}
.ke-di-tier dt{color:var(--ke-dark-text-muted)}
.ke-di-tier dd{margin:0;color:var(--ke-dark-text)}
.ke-di-limits{margin:10px 0 0;padding-left:18px;font-size:12.5px;color:var(--ke-amber-text);line-height:1.45}
`
