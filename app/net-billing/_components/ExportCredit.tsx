'use client'

import { useEffect, useMemo, useState } from 'react'
import { card, label, input, muted, h2, fmt } from '@/app/my-energy/_components/ui'
import { useActiveRecord } from '@/lib/refdata/useRefData'
import { tariffFromPublic } from '@/lib/refdata/types'
import { marginalSaving } from '@/lib/energy/engine/tariff'
import { loadSavedEstimates } from '@/lib/solar/report'
import { CalcLayout, CalcInputs, CalcResult, CalcMeaning, CalcReliability, CalcWarnings, CalcWorkings } from '@/components/calc/CalcKit'
import { LoadNotice } from '@/components/net/LoadNotice'
import { buildWorkings } from '@/lib/energy/workings'
import { reliability, type SourcedInput } from '@/lib/energy/reliability'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const digits = (v: string) => v.replace(/[^\d.,]/g, '')

/**
 * Export-credit illustration (audit §20.2c): what a month of solar is worth
 * used at home vs sent to JPS. The credit rate comes only from an approved
 * tariff record that includes it, or from the visitor's own agreement
 * (labelled as theirs). The home saving uses the approved tariff's rate
 * for the last kWh. Never an approval or a quote.
 */
export default function ExportCredit() {
  const tariffState = useActiveRecord('tariff', 'residential')
  const record = tariffState.record
  const [solar, setSolar] = useState('')
  const [solarFrom, setSolarFrom] = useState<string | null>(null)
  const [share, setShare] = useState('')
  const [use, setUse] = useState('')
  const [own, setOwn] = useState('')

  useEffect(() => {
    const est = loadSavedEstimates()[0]
    if (est?.production) {
      setSolar(String(Math.round(est.production.base / 12)))
      setSolarFrom(`your saved rooftop estimate (${est.system.kwp.toFixed(1)} kW)`)
    }
    try {
      const bills = JSON.parse(localStorage.getItem('ke-bill-history-v1') ?? '[]') as { kwh: number; periodEnd: string }[]
      const last = Array.isArray(bills) ? [...bills].filter((b) => b.kwh > 0).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).pop() : null
      if (last) setUse(String(Math.round(last.kwh)))
    } catch {
      /* storage off */
    }
  }, [])

  const approvedCredit = record?.data.exportCreditPerKwh ?? null
  const credit = approvedCredit ?? num(own) ?? null
  const creditBasis = approvedCredit != null ? 'approved' : num(own) != null ? 'yours' : null
  const today = new Date().toISOString().slice(0, 10)

  const r = useMemo(() => {
    const s = num(solar)
    const sh = num(share)
    if (!s || sh == null || sh < 0 || sh > 100) return null
    const u = num(use)
    // You can't use more solar at home than the home uses — the rest goes out.
    const wanted = (s * sh) / 100
    const self = u ? Math.min(wanted, u) : wanted
    const capped = wanted > self
    const exported = s - self
    const t = record ? tariffFromPublic(record) : null
    const home = t && u && self > 0 ? marginalSaving(t, u, self, today) : null
    return { self, exported, capped, home: home?.ok ? home.value : null, homeMsg: home && !home.ok ? home.message : null, exportValue: credit != null ? exported * credit : null }
  }, [solar, share, use, credit, record, today])

  // "How this was worked out" (audit §24.2).
  const ecInputs: SourcedInput[] = [
    ...(solar.trim() ? [{ label: 'Solar a month', value: `${solar} kWh${solarFrom ? ` (from ${solarFrom})` : ''}`, source: 'entered' as const }] : []),
    ...(share.trim() ? [{ label: 'Share used at home', value: `${share}%`, source: 'entered' as const }] : []),
    ...(use.trim() ? [{ label: 'Monthly use', value: `${use} kWh`, source: 'entered' as const }] : []),
    ...(credit != null ? [{ label: 'Export credit', value: `J$${fmt(credit, 2)} per kWh`, source: creditBasis === 'approved' ? ('reference' as const) : ('entered' as const) }] : []),
    ...(record && r?.home ? [{ label: 'JPS tariff', value: record.name, source: 'reference' as const }] : []),
  ]
  const ecWorkings = buildWorkings({
    method: [
      'Used at home = solar a month × the share you use at home, but never more than your home uses in the month.',
      'Sent to JPS = solar a month − what is used at home.',
      'Worth at home = the JPS bill at your use minus the bill with that many fewer kWh, on the approved tariff — the top block plus fuel and other per-kWh charges.',
      'Worth exported = kWh sent to JPS × the export credit.',
    ],
    inputs: ecInputs,
    sources: [
      record && (r?.home || creditBasis === 'approved') ? { name: record.name, publisher: record.source.title, date: record.source.retrievedAt, url: record.source.url ?? undefined } : null,
    ],
  })

  const basisText =
    approvedCredit != null
      ? `Export credit J$${fmt(approvedCredit, 2)}/kWh from the approved tariff record “${record!.name}” (source: ${record!.source.title}, read ${record!.source.retrievedAt}).`
      : creditBasis === 'yours'
        ? 'Export credit: your figure, as you entered it — we haven’t verified it.'
        : tariffState.failed
          ? 'The export side is left blank until the published rate loads — or enter the rate in your JPS agreement.'
          : 'We don’t have a verified export credit rate on record, so the export side is left blank. It’s in your JPS agreement — enter it to see it.'

  const inputs = (
    <CalcInputs title="Your solar and your use" id="nb-credit-in">
      <div className="ke-nb-grid">
        <div>
          <label htmlFor="nb-solar" style={label}>Solar a month (kWh)</label>
          <input id="nb-solar" style={input} inputMode="decimal" value={solar} onChange={(e) => (setSolar(digits(e.target.value)), setSolarFrom(null))} placeholder="From an estimate" />
          {solarFrom && <small style={muted}>From {solarFrom}</small>}
        </div>
        <div>
          <label htmlFor="nb-share" style={label}>Share you use at home (%)</label>
          <input id="nb-share" style={input} inputMode="decimal" value={share} onChange={(e) => setShare(digits(e.target.value))} placeholder="Your estimate" />
        </div>
        <div>
          <label htmlFor="nb-use" style={label}>Your monthly use (kWh)</label>
          <input id="nb-use" style={input} inputMode="decimal" value={use} onChange={(e) => setUse(digits(e.target.value))} placeholder="From your bill" />
        </div>
        {approvedCredit == null && (
          <div>
            <label htmlFor="nb-own" style={label}>Export credit in your agreement (J$/kWh)</label>
            <input id="nb-own" style={input} inputMode="decimal" value={own} onChange={(e) => setOwn(digits(e.target.value))} placeholder="If you have it" />
          </div>
        )}
      </div>
      {tariffState.failed && <LoadNotice status={tariffState.status} failure={tariffState.failure} what="the published JPS tariff and export credit" then="Those columns stay blank until they load." onRetry={tariffState.retry} compact testId="nb-tariff-state" />}
    </CalcInputs>
  )

  const results = (
    <>
      <CalcResult title="What a month of solar is worth" testId="nb-credit-result">
        {!r ? (
          <p className="ke-nb-muted">Enter your solar a month and the share you use at home to see the split.</p>
        ) : (
          <table className="ke-nb-table" data-testid="nb-credit-table">
            <thead>
              <tr>
                <th scope="col">Where it goes</th>
                <th scope="col">kWh a month</th>
                <th scope="col">Worth a month</th>
                <th scope="col">Per kWh</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Used at home</th>
                <td>{fmt(r.self, 0)}</td>
                <td>{r.home ? `J$${fmt(r.home.saving, 0)}` : '—'}</td>
                <td>{r.home ? `J$${fmt(r.home.perKwh, 2)} saved` : '—'}</td>
              </tr>
              <tr>
                <th scope="row">Sent to JPS</th>
                <td>{fmt(r.exported, 0)}</td>
                <td>{r.exportValue != null ? `J$${fmt(r.exportValue, 0)}` : '—'}</td>
                <td>{credit != null ? `J$${fmt(credit, 2)} credited` : '—'}</td>
              </tr>
            </tbody>
          </table>
        )}
        <p className="ke-nb-muted" data-testid="nb-credit-basis">
          {basisText}
          {tariffState.status === 'empty' && ' No approved electricity tariff is on record yet, so the home-use saving can’t be priced.'}
        </p>
      </CalcResult>
      {r?.home && credit != null && credit < r.home.perKwh && (
        <CalcMeaning>
          <p>Each kWh you use yourself is worth about {fmt(r.home.perKwh / credit, 1)}× a kWh you export — which is why using or storing your own solar usually pays better than sending it out.</p>
        </CalcMeaning>
      )}
      {r && ecInputs.length > 0 && <CalcReliability r={reliability(ecInputs, (r.capped ? 1 : 0) + (r.homeMsg ? 1 : 0))} />}
      <CalcWarnings
        items={[
          ...(r?.capped ? [<span key="c" data-testid="nb-capped">Your home uses {fmt(num(use)!, 0)} kWh a month, so no more than that can be used at home — the rest is counted as exported.</span>] : []),
          ...(r?.homeMsg ? [r.homeMsg] : []),
        ]}
      />
      {r && <CalcWorkings w={ecWorkings} testId="nb-workings" />}
    </>
  )

  return (
    <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="nb-credit" data-testid="nb-credit">
      <h2 id="nb-credit" style={h2}>Using it vs exporting it — an illustration</h2>
      <CalcLayout
        intro="A worked example with your numbers. It’s an estimate from this site, not an approval or a quote — your JPS agreement and bills decide the real figures."
        inputs={inputs}
        results={results}
        summary={r ? <>{fmt(r.self, 0)} kWh used at home · {fmt(r.exported, 0)} kWh sent to JPS</> : undefined}
      />
    </section>
  )
}
