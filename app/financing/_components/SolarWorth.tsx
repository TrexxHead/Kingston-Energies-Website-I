'use client'

import { WORTH_MEASURES, downloadText, solarWorthCsv, worthCell } from '@/lib/exports/csv'
import { useEffect, useMemo, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { label, input, muted, fmt } from '@/app/my-energy/_components/ui'
import { solarInvestment, INVESTMENT_DEFAULTS, type InvestmentMetrics } from '@/lib/energy/engine/finance'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'
import type { SourcedInput } from '@/lib/energy/reliability'

/**
 * Is solar worth it — cash or financed? (audit §13.1, §13.2b–f)
 * Bill now / after / loan payment; cash vs finance over the years; NPV, IRR
 * and discounted payback; sensitivity to electricity prices; battery
 * replacement and maintenance only as the visitor enters them; CSV export.
 */

const KEY = 'ke-financing-worth-v1'
const money = (v: number) => `${v < 0 ? '−' : ''}J$${fmt(Math.abs(Math.round(v)), 0)}`
const n = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/,/g, '')))
const digits = (v: string) => v.replace(/[^\d.,-]/g, '')
const SENSITIVITY = [-2, 0, 3, 6]

interface WorthForm {
  billNow: string
  years: string
  priceChange: string
  maintenance: string
  batteryYear: string
  batteryCost: string
  discount: string
}
const EMPTY: WorthForm = { billNow: '', years: String(INVESTMENT_DEFAULTS.years), priceChange: '0', maintenance: '', batteryYear: '', batteryCost: '', discount: '' }

export default function SolarWorth({ price, saving, loan }: { price: number; saving: number | undefined; loan: { upfront: number; monthly: number[]; instalmentMonthly: number } | null }) {
  const [w, setW] = useState<WorthForm>(EMPTY)
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
      if (s) setW({ ...EMPTY, ...s })
    } catch {
      /* storage unavailable */
    }
  }, [])
  const set = <K extends keyof WorthForm>(k: K, v: string) =>
    setW((x) => {
      const next = { ...x, [k]: v }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })

  const base = {
    price,
    monthlySaving: saving ?? 0,
    years: n(w.years),
    maintenancePerYear: n(w.maintenance),
    batteryReplacement: n(w.batteryYear) && n(w.batteryCost) ? { year: n(w.batteryYear)!, cost: n(w.batteryCost)! } : null,
    discountRatePct: n(w.discount) ?? null,
    loan: loan ? { upfront: loan.upfront, monthly: loan.monthly } : null,
  }
  const r = useMemo(() => solarInvestment({ ...base, priceChangePctPerYear: n(w.priceChange) ?? 0 }), [JSON.stringify(base), w.priceChange]) // eslint-disable-line react-hooks/exhaustive-deps
  const sens = useMemo(() => SENSITIVITY.map((pc) => ({ pc, r: solarInvestment({ ...base, priceChangePctPerYear: pc }) })), [JSON.stringify(base)]) // eslint-disable-line react-hooks/exhaustive-deps
  const billNow = n(w.billNow)
  const billAfter = billNow != null && saving != null ? Math.max(0, billNow - saving) : null

  const worthInputs: SourcedInput[] = [
    { label: 'System price', value: money(price), source: 'entered' },
    ...(saving != null ? [{ label: 'Bill saving a month', value: money(saving), source: 'entered' as const }] : []),
    { label: 'Years', value: w.years || String(INVESTMENT_DEFAULTS.years), source: (w.years || String(INVESTMENT_DEFAULTS.years)) === String(INVESTMENT_DEFAULTS.years) ? 'assumed' : 'entered' },
    { label: 'Electricity price change', value: `${w.priceChange || 0}% a year`, source: (w.priceChange || '0') === '0' ? 'assumed' : 'entered' },
    { label: 'Panel output loss', value: `${INVESTMENT_DEFAULTS.degradationPctPerYear}% a year`, source: 'assumed' },
    ...(n(w.discount) != null ? [{ label: 'Discount rate', value: `${w.discount}% a year`, source: 'entered' as const }] : []),
    ...(n(w.maintenance) ? [{ label: 'Maintenance', value: `J$${w.maintenance} a year`, source: 'entered' as const }] : []),
    ...(base.batteryReplacement ? [{ label: 'Battery replacement', value: `J$${w.batteryCost} in year ${w.batteryYear}`, source: 'entered' as const }] : []),
    ...(loan ? [{ label: 'Loan', value: `from the loan above (${money(loan.instalmentMonthly)} a month)`, source: 'entered' as const }] : []),
  ]
  const workings = buildWorkings({
    method: [
      'Each year’s bill saving = monthly saving × 12, grown by the electricity price change and reduced by the panels’ yearly output loss.',
      'Costs: cash = the price on day one; finance = the loan’s upfront cash and monthly payments. Maintenance and a battery replacement only as you entered them.',
      'Better off by = all bill savings − all costs. Pays for itself = the first year savings add up to the costs so far.',
      'In today’s money: each year’s figure is divided by (1 + discount rate) for every year in the future (net present value and discounted payback).',
      'Rate of return (IRR) = the yearly rate at which savings and costs balance out.',
      'The price-change table re-runs the same comparison at −2%, 0%, +3% and +6% a year.',
    ],
    inputs: worthInputs,
    assumptions: r.ok ? r.assumptions.map((a) => a.description) : [],
  })

  const field = (id: string, text: string, k: keyof WorthForm, hint?: string) => (
    <div>
      <label htmlFor={id} style={label}>{text}</label>
      <input id={id} style={input} inputMode="decimal" placeholder={hint} value={w[k]} onChange={(e) => set(k, digits(e.target.value))} />
    </div>
  )

  function downloadCsv() {
    if (!r.ok) return
    // The same rows as the two tables on the page, plus the year-by-year figures (audit KE-025).
    const csv = solarWorthCsv({
      price,
      savingPerMonth: saving ?? null,
      years: n(w.years) ?? INVESTMENT_DEFAULTS.years,
      priceChangePct: n(w.priceChange) ?? 0,
      result: r.value,
      hasLoan: !!loan,
      sensitivity: sens.map(({ pc, r: x }) => ({ pc, cashNet: x.ok ? x.value.cash.net : null, cashPayback: x.ok ? x.value.cash.paybackYear : null, financeNet: x.ok && x.value.finance ? x.value.finance.net : null })),
      assumptions: r.assumptions.map((a) => a.description),
    })
    downloadText(csv, 'solar-cash-vs-finance.csv')
  }

  if (!price) return <p style={{ ...muted, margin: 0 }}>Enter the price from your quote in step 1 first.</p>
  if (!saving) return <p style={{ ...muted, margin: 0 }}>Enter the monthly bill saving under “Can I afford it?” (the solar estimator works it out).</p>

  const cell = (x: InvestmentMetrics | null, k: keyof InvestmentMetrics) => worthCell(x, k, money, (v) => `${fmt(v, 1)}% a year`)

  return (
    <div style={{ display: 'grid', gap: 14 }} data-testid="solar-worth">
      <div className="ke-fx-two">
        {field('sw-bill', 'Your JPS bill now (J$ a month)', 'billNow', 'From your latest bill')}
        {field('sw-years', 'Years to look ahead', 'years')}
      </div>
      {billNow != null && billAfter != null && (
        <div className="ke-fx-tablewrap">
          <table className="ke-fx-table" data-testid="sw-monthly">
            <thead>
              <tr>
                <th scope="col">Each month</th>
                <th scope="col">Bill</th>
                <th scope="col">Loan</th>
                <th scope="col">You pay</th>
                <th scope="col">vs now</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Now, without solar</th>
                <td>{money(billNow)}</td>
                <td>—</td>
                <td>{money(billNow)}</td>
                <td>—</td>
              </tr>
              {loan && (
                <tr>
                  <th scope="row">With solar, while repaying</th>
                  <td>{money(billAfter)}</td>
                  <td>{money(loan.instalmentMonthly)}</td>
                  <td>{money(billAfter + loan.instalmentMonthly)}</td>
                  <td>{billAfter + loan.instalmentMonthly - billNow > 0 ? '+' : ''}{money(billAfter + loan.instalmentMonthly - billNow)}</td>
                </tr>
              )}
              <tr>
                <th scope="row">With solar{loan ? ', loan paid off' : ''}</th>
                <td>{money(billAfter)}</td>
                <td>—</td>
                <td>{money(billAfter)}</td>
                <td>{money(billAfter - billNow)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <details>
        <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>Costs and assumptions you can change</summary>
        <div className="ke-fx-two" style={{ marginTop: 10 }}>
          {field('sw-pc', 'Electricity price change a year (%)', 'priceChange')}
          {field('sw-disc', 'Discount rate (% a year)', 'discount', 'e.g. what savings earn')}
          {field('sw-maint', 'Maintenance a year (J$)', 'maintenance', 'Not included until entered')}
          {field('sw-by', 'Battery replaced in year', 'batteryYear', 'e.g. 10')}
          {field('sw-bc', 'Battery replacement cost (J$)', 'batteryCost', 'From your installer')}
        </div>
        <p style={{ ...muted, fontSize: 12.5, margin: '8px 0 0' }}>We don’t guess maintenance or battery prices — ask your installer and enter them. The discount rate is what your money could earn elsewhere; it turns future savings into today’s money (NPV).</p>
      </details>

      {r.ok ? (
        <>
          <div className="ke-fx-tablewrap">
            <table className="ke-fx-table" data-testid="sw-compare">
              <thead>
                <tr>
                  <th scope="col">Over {w.years || INVESTMENT_DEFAULTS.years} years</th>
                  <th scope="col">Pay cash</th>
                  <th scope="col">Finance</th>
                </tr>
              </thead>
              <tbody>
                {WORTH_MEASURES.map(([t, k]) => (
                  <tr key={k}>
                    <th scope="row">{t}</th>
                    <td>{cell(r.value.cash, k)}</td>
                    <td>{loan ? cell(r.value.finance, k) : 'Set up a loan above'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ke-fx-tablewrap">
            <table className="ke-fx-table" data-testid="sw-sensitivity">
              <caption style={{ ...muted, fontSize: 12.5, textAlign: 'left', paddingBottom: 6 }}>If electricity prices change each year</caption>
              <thead>
                <tr>
                  <th scope="col">Price change</th>
                  <th scope="col">Cash: better off by</th>
                  <th scope="col">Cash: pays back</th>
                  {loan && <th scope="col">Finance: better off by</th>}
                </tr>
              </thead>
              <tbody>
                {sens.map(({ pc, r: s }) => (
                  <tr key={pc}>
                    <th scope="row">{pc > 0 ? '+' : ''}{pc}% a year</th>
                    <td>{s.ok ? money(s.value.cash.net) : '—'}</td>
                    <td>{s.ok && s.value.cash.paybackYear ? `Year ${s.value.cash.paybackYear}` : 'Not within the years'}</td>
                    {loan && <td>{s.ok && s.value.finance ? money(s.value.finance.net) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ke-fx-save" onClick={downloadCsv} data-testid="sw-csv">
              <Download size={15} aria-hidden /> Download this comparison (CSV)
            </button>
            <button type="button" className="ke-fx-save" onClick={() => window.print()}>
              <Printer size={15} aria-hidden /> Print or save as PDF
            </button>
          </div>
          <ul style={{ ...muted, fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
            {r.assumptions.map((a) => (
              <li key={a.id}>{a.description}</li>
            ))}
            {r.warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
            <li>An estimate to plan with — not a lender’s offer. Only the lender’s written terms are final.</li>
          </ul>
          <CalcReliability r={workingsReliability(workings, r.warnings.length)} /><CalcWorkings w={workings} testId="sw-workings" />
        </>
      ) : (
        <p role="alert" style={muted}>{r.message}</p>
      )}
    </div>
  )
}
