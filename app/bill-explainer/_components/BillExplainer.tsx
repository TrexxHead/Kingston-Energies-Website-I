'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Info } from 'lucide-react'
import { card, label, input, muted, h2, Btn, fmt } from '@/app/my-energy/_components/ui'
import { summariseBill, compareBills, type BillInput, type ReadingType } from '@/lib/energy/engine/bills'
import { periodCost, marginalSaving } from '@/lib/energy/engine/tariff'
import { tariffFromPublic, type PublicRecord } from '@/lib/refdata/types'
import type { BillReading } from '@/lib/bills/billReading'
import BillPhotoReader, { type BillPreview } from './BillPhotoReader'
import { interpretBill } from '@/lib/bills/interpret'
import { useRecords } from '@/lib/refdata/useRefData'
import { LoadNotice } from '@/components/net/LoadNotice'
import { CalcLayout, CalcInputs, CalcResult, CalcWarnings, CalcWorkings } from '@/components/calc/CalcKit'
import { buildWorkings } from '@/lib/energy/workings'
import type { SourcedInput } from '@/lib/energy/reliability'
import BillHistory, { type HistoryBill } from './BillHistory'

/**
 * Bill Explainer (roadmap P2). Explains a JPS bill from the numbers printed
 * on it: daily use, what each kWh really costs, and — with a previous bill —
 * how much of the change came from more days, more use, a higher price or
 * fixed charges. It never concludes that a bill or meter is wrong.
 */

interface BillForm {
  periodStart: string
  periodEnd: string
  kwh: string
  readingType: ReadingType
  currentCharges: string
  fixedCharges: string
  arrears: string
  credits: string
}

const EMPTY: BillForm = { periodStart: '', periodEnd: '', kwh: '', readingType: 'actual', currentCharges: '', fixedCharges: '', arrears: '', credits: '' }
const STORE = 'ke-bill-explainer-v1'
const n = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(/,/g, '')))
const money = (v: number) => `J$${fmt(Math.abs(v), 0)}`
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${money(v)}`

function toInput(f: BillForm): BillInput {
  return {
    periodStart: f.periodStart,
    periodEnd: f.periodEnd,
    kwh: n(f.kwh) ?? NaN,
    readingType: f.readingType,
    currentCharges: n(f.currentCharges) ?? NaN,
    fixedCharges: n(f.fixedCharges),
    arrears: n(f.arrears),
    credits: n(f.credits),
  }
}
const filled = (f: BillForm) => !!(f.periodStart && f.periodEnd && f.kwh && f.currentCharges)

type Flags = Partial<Record<keyof BillForm, { confidence: 'high' | 'medium' | 'low'; seen: string | null }>>

function BillFields({ id, f, set, flags }: { id: string; f: BillForm; set: (f: BillForm) => void; flags?: Flags }) {
  const field = (k: keyof BillForm, text: string, opts: { type?: string; hint?: string } = {}) => (
    <div>
      <label htmlFor={`${id}-${k}`} style={label}>{text}</label>
      <input
        id={`${id}-${k}`}
        style={{ ...input, ...(flags?.[k] && flags[k]!.confidence !== 'high' ? { borderColor: '#f6c66b', boxShadow: '0 0 0 1px #f6c66b' } : {}) }}
        aria-describedby={flags?.[k] && flags[k]!.confidence !== 'high' ? `${id}-${k}-chk` : undefined}
        type={opts.type ?? 'text'}
        inputMode={opts.type ? undefined : 'decimal'}
        placeholder={opts.hint}
        value={f[k]}
        onChange={(e) => set({ ...f, [k]: opts.type ? e.target.value : e.target.value.replace(/[^\d.,]/g, '') })}
      />
      {flags?.[k] && flags[k]!.confidence !== 'high' && (
        <small id={`${id}-${k}-chk`} style={{ display: 'block', marginTop: 4, fontSize: 11.5, color: 'var(--ke-amber-text)' }}>
          {flags[k]!.seen ? `Read as “${flags[k]!.seen}” — check this` : 'Couldn’t read this — check your bill'}
        </small>
      )}
    </div>
  )
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
      {field('periodStart', 'Period from', { type: 'date' })}
      {field('periodEnd', 'Period to', { type: 'date' })}
      {field('kwh', 'kWh used', { hint: 'e.g. 312' })}
      <div>
        <label htmlFor={`${id}-reading`} style={label}>Meter reading</label>
        <select id={`${id}-reading`} style={input} value={f.readingType} onChange={(e) => set({ ...f, readingType: e.target.value as ReadingType })}>
          <option value="actual">Actual (A)</option>
          <option value="estimated">Estimated (E)</option>
          <option value="unknown">Not sure</option>
        </select>
      </div>
      {field('currentCharges', 'Current charges J$', { hint: 'this period only' })}
      {field('fixedCharges', 'Customer charge J$', { hint: 'optional' })}
      {field('arrears', 'Balance brought forward J$', { hint: 'optional' })}
      {field('credits', 'Payments / credits J$', { hint: 'optional' })}
    </div>
  )
}

export default function BillExplainer() {
  const [current, setCurrent] = useState<BillForm>(EMPTY)
  const [previous, setPrevious] = useState<BillForm>(EMPTY)
  const [showPrev, setShowPrev] = useState(false)
  const [read, setRead] = useState<{ target: 'cur' | 'prev'; flags: Flags; checks: string[]; notes: string | null; fuelRate: number | null; preview: BillPreview | null } | null>(null)
  const applyReading = (target: 'cur' | 'prev') => (r: BillReading, checks: string[], preview: BillPreview) => {
    const str = (v: number | null) => (v == null ? '' : String(v))
    const form: BillForm = {
      periodStart: r.periodStart.value ?? '',
      periodEnd: r.periodEnd.value ?? '',
      kwh: str(r.kwh.value),
      readingType: r.readingType.value ?? 'unknown',
      currentCharges: str(r.currentCharges.value),
      fixedCharges: str(r.fixedCharges.value),
      arrears: str(r.arrears.value),
      credits: str(r.credits.value),
    }
    const flags: Flags = { periodStart: r.periodStart, periodEnd: r.periodEnd, kwh: r.kwh, readingType: r.readingType, currentCharges: r.currentCharges, fixedCharges: r.fixedCharges, arrears: r.arrears, credits: r.credits }
    // Optional lines that simply aren't on the bill aren't worth a warning.
    for (const k of ['fixedCharges', 'arrears', 'credits'] as const) if (r[k].value == null) delete flags[k]
    if (target === 'cur') setCurrent(form)
    else setPrevious(form)
    // Duplicate check against the bills already saved on this device.
    const allChecks = [...checks]
    try {
      const saved = JSON.parse(localStorage.getItem('ke-bill-history-v1') ?? '[]') as HistoryBill[]
      const dup = Array.isArray(saved) && saved.find((b) => b.periodEnd === form.periodEnd && String(b.kwh) === form.kwh)
      if (dup) allChecks.unshift(`You’ve already saved this bill (period to ${dup.periodEnd}, ${dup.kwh} kWh) — it won’t be added to your history twice.`)
    } catch {
      /* storage unavailable */
    }
    setRead((old) => {
      if (old?.preview?.url) URL.revokeObjectURL(old.preview.url)
      return { target, flags, checks: allChecks, notes: r.notes, fuelRate: r.fuelRatePerKwh.value, preview }
    })
  }
  // Every approved tariff in effect (residential, commercial…) — residential first by default.
  const [tariffId, setTariffId] = useState('')
  // The tariff IN FORCE for this bill's period (audit §9.1b), not today's.
  const tariffDate = /^\d{4}-\d{2}-\d{2}$/.test(current.periodStart) ? current.periodStart : new Date().toISOString().slice(0, 10)
  const tariffLoad = useRecords('tariff', tariffDate)
  const tariffs: PublicRecord<'tariff'>[] | undefined = tariffLoad.status === 'loading' ? undefined : tariffLoad.records
  useEffect(() => {
    const list = tariffLoad.records
    const res = list.find((t) => /residential/i.test(`${t.name} ${t.data.customerClass}`)) ?? list[0]
    setTariffId((prev) => (list.some((t) => t.id === prev) ? prev : res?.id ?? ''))
  }, [tariffLoad.records])
  const tariffRecord = tariffs === undefined ? undefined : (tariffs.find((t) => t.id === tariffId) ?? null)
  const tariff = tariffRecord ? tariffFromPublic(tariffRecord) : null

  // Remember the last bills on this device only (nothing is sent to us).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved?.current) setCurrent({ ...EMPTY, ...saved.current })
      if (saved?.previous) {
        setPrevious({ ...EMPTY, ...saved.previous })
        if (filled({ ...EMPTY, ...saved.previous })) setShowPrev(true)
      }
    } catch {
      /* storage unavailable */
    }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ current, previous }))
    } catch {
      /* storage unavailable */
    }
  }, [current, previous])

  const summary = useMemo(() => (filled(current) ? summariseBill(toInput(current)) : null), [current])
  const comparison = useMemo(() => (showPrev && filled(current) && filled(previous) ? compareBills(toInput(previous), toInput(current)) : null), [showPrev, current, previous])
  const onDate = tariffDate
  const priced = useMemo(() => (tariff && summary?.ok ? periodCost(tariff, summary.value.kwh, onDate) : null), [tariff, summary, onDate])
  const lastKwh = useMemo(() => (tariff && summary?.ok && summary.value.kwh > 0 ? marginalSaving(tariff, summary.value.kwh, Math.min(50, summary.value.kwh), onDate) : null), [tariff, summary, onDate])

  const interp = useMemo(
    () =>
      summary?.ok
        ? interpretBill({
            summary: summary.value,
            comparison: comparison?.ok ? comparison.value : null,
            readingType: current.readingType,
            previousReadingType: comparison?.ok ? previous.readingType : undefined,
            arrears: n(current.arrears) ?? 0,
            marginalPerKwh: lastKwh?.ok ? lastKwh.value.perKwh : null,
            tariffName: tariffRecord?.data.customerClass ?? null,
          })
        : null,
    [summary, comparison, current.readingType, previous.readingType, current.arrears, lastKwh, tariffRecord],
  )

  const effects = comparison?.ok
    ? [
        { key: 'period', label: 'Billing period length', value: comparison.value.effects.period, explain: `${comparison.value.current.days} days this bill vs ${comparison.value.previous.days} last time` },
        { key: 'consumption', label: 'How much you used', value: comparison.value.effects.consumption, explain: `${fmt(comparison.value.current.kwhPerDay, 1)} kWh a day vs ${fmt(comparison.value.previous.kwhPerDay, 1)}` },
        { key: 'price', label: 'Price per kWh', value: comparison.value.effects.price, explain: comparison.value.current.averageVariablePrice != null && comparison.value.previous.averageVariablePrice != null ? `J$${fmt(comparison.value.current.averageVariablePrice, 2)} vs J$${fmt(comparison.value.previous.averageVariablePrice, 2)} per kWh (energy, fuel and other per-kWh charges)` : '' },
        { key: 'fixed', label: 'Fixed charges', value: comparison.value.effects.fixed, explain: 'Customer charge' },
      ]
    : []
  const maxEffect = Math.max(1, ...effects.map((e) => Math.abs(e.value)))

  // "How this was worked out" (audit §24.2). Every bill figure is the visitor's (typed, or read from their bill and checked).
  const billRows = (f: BillForm, which: string): SourcedInput[] =>
    (
      [
        ['Period', f.periodStart && f.periodEnd ? `${f.periodStart} to ${f.periodEnd}` : ''],
        ['kWh used', f.kwh ? `${f.kwh} kWh` : ''],
        ['Meter reading', f.readingType === 'actual' ? 'actual' : f.readingType === 'estimated' ? 'estimated' : 'not sure'],
        ['Current charges', f.currentCharges ? `J$${f.currentCharges}` : ''],
        ['Customer charge', f.fixedCharges ? `J$${f.fixedCharges}` : ''],
        ['Balance brought forward', f.arrears ? `J$${f.arrears}` : ''],
        ['Payments / credits', f.credits ? `J$${f.credits}` : ''],
      ] as [string, string][]
    )
      .filter(([, v]) => v)
      .map(([l, v]) => ({ label: `${which}: ${l.toLowerCase()}`, value: v, source: 'entered' as const }))
  const workings = summary?.ok
    ? buildWorkings({
        method: [
          'Days = period end − period start. kWh a day = kWh used ÷ days.',
          `Average price per kWh = ${summary.value.fixedKnown ? '(current charges − customer charge)' : 'current charges'} ÷ kWh used.`,
          'Amount due = current charges + any balance brought forward − payments and credits.',
          comparison?.ok ? 'The change between bills is split into four parts that add up exactly: more or fewer days (at the old daily use and price), a change in kWh a day (at the old price), a change in price per kWh, and a change in fixed charges.' : '',
          lastKwh?.ok ? 'Each kWh you cut = the bill at your use minus the bill with 50 kWh less (or all of it, if under 50), on the approved tariff, divided by the kWh cut — the top block plus fuel and other per-kWh charges.' : '',
          interp?.save ? 'What you could save = the kWh you cut × the price per kWh shown, for a month and for a year.' : '',
        ],
        inputs: [...billRows(current, 'This bill'), ...(comparison?.ok ? billRows(previous, 'Previous bill') : []), ...(tariffRecord && priced?.ok ? [{ label: 'JPS tariff', value: tariffRecord.name, source: 'reference' as const }] : [])],
        sources: [tariffRecord && (priced?.ok || lastKwh?.ok) ? { name: tariffRecord.name, publisher: tariffRecord.source.title, date: tariffRecord.effectiveFrom, dateLabel: 'in force from' as const, url: tariffRecord.source.url ?? undefined } : null],
        assumptions: [...(summary.assumptions ?? []), ...(comparison?.ok ? comparison.assumptions : []), ...(priced?.ok ? priced.assumptions : [])].map((a) => a.description),
      })
    : null

  const inputs = (
      <CalcInputs title="Your latest bill" id="cur-title">
        <p style={{ ...muted, margin: 0 }}>Copy the numbers from your JPS bill — or let us read them. “Current charges” means this period’s charges only — not any balance carried over.</p>
        <BillPhotoReader onRead={applyReading('cur')} />
        {read?.target === 'cur' && <ReadSummary read={read} onDone={() => setRead(null)} />}
        <SideBySide preview={read?.target === 'cur' ? read.preview : null}>
          <BillFields id="cur" f={current} set={setCurrent} flags={read?.target === 'cur' ? read.flags : undefined} />
        </SideBySide>
        {!showPrev ? (
          <div>
            <Btn variant="ghost" onClick={() => setShowPrev(true)}>Compare with my previous bill</Btn>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--ke-dark-hairline)', paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <h3 style={{ ...h2, fontSize: 17 }}>Previous bill</h3>
              <Btn variant="ghost" onClick={() => (setShowPrev(false), setPrevious(EMPTY))}>Remove</Btn>
            </div>
            <BillPhotoReader onRead={applyReading('prev')} />
            {read?.target === 'prev' && <ReadSummary read={read} onDone={() => setRead(null)} />}
            <SideBySide preview={read?.target === 'prev' ? read.preview : null}>
              <BillFields id="prev" f={previous} set={setPrevious} flags={read?.target === 'prev' ? read.flags : undefined} />
            </SideBySide>
          </div>
        )}
        <p style={{ ...muted, fontSize: 12.5, margin: 0 }}>Numbers you type stay on this device. A photo or PDF is sent only when you use “Read my bill”, just to read it.</p>
      </CalcInputs>
  )

  const results = (
    <>
      {!summary?.ok && (
        <CalcResult title="What this bill says">
          {summary && !summary.ok ? <p role="alert" style={{ ...muted, margin: 0 }}>{summary.message}</p> : <p style={{ ...muted, margin: 0 }}>Fill in the period, kWh and current charges from your bill to see what it says.</p>}
        </CalcResult>
      )}
      {summary?.ok && (
        <CalcResult title="What this bill says" testId="bill-summary">
          <div className="ke-tiles">
            <div>
              <span>{fmt(summary.value.kwhPerDay, 1)}<em> kWh</em></span>
              <small>a day, over {summary.value.days} days</small>
            </div>
            <div>
              <span>{summary.value.averageVariablePrice != null ? <>J${fmt(summary.value.averageVariablePrice, 2)}</> : '—'}</span>
              <small>average per kWh{summary.value.fixedKnown ? ' (excluding customer charge)' : ''}</small>
            </div>
            <div>
              <span>{money(summary.value.amountDue)}</span>
              <small>amount due{(n(current.arrears) ?? 0) > 0 ? ' — includes an earlier balance' : ''}</small>
            </div>
          </div>
          {current.readingType !== 'actual' && (
            <p className="ke-note">
              <Info size={15} aria-hidden /> This bill uses an <strong>estimated</strong> reading. The next actual reading may correct it up or down — a big swing after an estimate is usually a catch-up, not new usage.
            </p>
          )}
          {(n(current.arrears) ?? 0) > 0 && (
            <p className="ke-note">
              <Info size={15} aria-hidden /> J${fmt(n(current.arrears) ?? 0, 0)} of the amount due is a balance from before this period. It raises what you owe but isn’t electricity you used this month.
            </p>
          )}

          {tariffLoad.status === 'failed' || tariffLoad.status === 'offline' ? (
            <LoadNotice status={tariffLoad.status} failure={tariffLoad.failure} what="the published JPS tariff" then="The price of each extra kWh and the tariff comparison are left out until it loads." onRetry={tariffLoad.retry} testId="bill-tariff-state" />
          ) : tariffRecord === undefined ? null : !tariff ? (
            <p style={{ ...muted, margin: 0 }}>Once the current JPS tariff is entered and approved by our team, this page will also show what each extra kWh really costs you and how this bill lines up with the published rates.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {(tariffs?.length ?? 0) > 1 && (
                <div style={{ maxWidth: 360 }}>
                  <label htmlFor="be-tariff" style={label}>Your rate (on your bill)</label>
                  <select id="be-tariff" style={input} value={tariffId} onChange={(e) => setTariffId(e.target.value)}>
                    {tariffs!.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.data.customerClass}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <p style={{ ...muted, fontSize: 12.5, margin: 0 }} data-testid="tariff-in-force">
                Rate used: {tariffRecord?.name} — the approved tariff in force on {tariffDate}{tariffRecord?.effectiveFrom ? ` (effective from ${tariffRecord.effectiveFrom})` : ''}.
              </p>
              {lastKwh?.ok && (
                <p style={{ ...muted, margin: 0 }}>
                  <strong style={{ color: 'var(--ke-ink-strong)' }}>Each kWh you cut saves about J${fmt(lastKwh.value.perKwh, 2)}</strong> at this level of use — {summary.value.averageVariablePrice != null && lastKwh.value.perKwh > summary.value.averageVariablePrice ? 'more than' : 'different from'} the J${fmt(summary.value.averageVariablePrice ?? 0, 2)} average, because the last kWh on a bill is charged at the highest block and fixed charges don’t fall.
                </p>
              )}
              {priced?.ok && (
                <details>
                  <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>Compare with the published tariff</summary>
                  <table className="ke-table">
                    <tbody>
                      {priced.value.lines.map((l) => (
                        <tr key={l.label}>
                          <td>{l.label}</td>
                          <td>{money(l.amount)}</td>
                        </tr>
                      ))}
                      <tr className="is-total">
                        <td>Published-tariff total for {fmt(summary.value.kwh, 0)} kWh</td>
                        <td>{money(priced.value.total)}</td>
                      </tr>
                      <tr>
                        <td>Current charges on your bill</td>
                        <td>{money(n(current.currentCharges) ?? 0)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p style={{ ...muted, fontSize: 12.5, margin: '8px 0 0' }}>
                    Priced with {priced.assumptions[0]?.description.replace(/^Priced with /, '')} A difference is normal — fuel and IPP charges change monthly, and foreign-exchange adjustments, GCT thresholds or part-month rate changes may apply. This comparison doesn’t mean your bill is wrong; contact JPS if something looks off.
                  </p>
                </details>
              )}
            </div>
          )}
        </CalcResult>
      )}

      {comparison && !comparison.ok && <CalcWarnings items={[comparison.message]} />}

      {comparison?.ok && (
        <CalcResult title={`Why it ${comparison.value.currentChargesChange >= 0 ? 'went up' : 'went down'} by ${money(comparison.value.currentChargesChange)}`} testId="bill-change">
          <div>
            <p style={{ ...muted, margin: 0 }}>
              Current charges, previous bill → this bill. The four parts below add up exactly to the change.
              {comparison.value.kwhPerDayChangePct != null && ` Your daily use ${comparison.value.kwhPerDayChangePct >= 0 ? 'rose' : 'fell'} ${fmt(Math.abs(comparison.value.kwhPerDayChangePct), 0)}%.`}
            </p>
          </div>
          <ul className="ke-effects" aria-label="What changed">
            {effects.map((e) => (
              <li key={e.key}>
                <div className="ke-effects__head">
                  <span>{e.label}</span>
                  <strong className={e.value >= 0 ? 'is-up' : 'is-down'}>
                    {e.value >= 0 ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />} {signed(e.value)}
                  </strong>
                </div>
                <div className="ke-effects__track" aria-hidden>
                  <i className={e.value >= 0 ? 'is-up' : 'is-down'} style={{ width: `${(Math.abs(e.value) / maxEffect) * 50}%`, [e.value >= 0 ? 'left' : 'right']: '50%' } as React.CSSProperties} />
                </div>
                {e.explain && <small>{e.explain}</small>}
              </li>
            ))}
          </ul>
          {comparison.value.flags.map((f) => (
            <p key={f} className="ke-note">
              <Info size={15} aria-hidden /> {f}
            </p>
          ))}
        </CalcResult>
      )}
      {workings && <CalcWorkings w={workings} testId="bill-workings" />}
    </>
  )

  const detail = interp ? (
    <>
        <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="int-title" data-testid="bill-interpretation">
          <h2 id="int-title" style={h2}>What this means for you</h2>
          <div className="ke-abcd">
            <div>
              <h3><span>A</span> What happened</h3>
              <ul>{interp.what.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div>
              <h3><span>B</span> Why it might have happened</h3>
              <p className="ke-abcd-note">Possibilities to check — not conclusions.</p>
              <ul>{interp.why.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div>
              <h3><span>C</span> What you can do</h3>
              <ul>{interp.todo.map((t) => <li key={t.text}>{t.href ? <a href={t.href}>{t.text}</a> : t.text}</li>)}</ul>
            </div>
            <div>
              <h3><span>D</span> What you could save</h3>
              {interp.save ? (
                <>
                  <table className="ke-table" data-testid="bill-savings">
                    <thead><tr><td>If you cut use by</td><td>kWh a month</td><td>A month</td><td>A year</td></tr></thead>
                    <tbody>
                      {interp.save.scenarios.map((x) => (
                        <tr key={x.label}><td>{x.label} — {x.cutPct}%</td><td>{fmt(x.kwhPerMonth, 0)}</td><td>{money(x.perMonth)}</td><td>{money(x.perYear)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="ke-abcd-note">Priced at J${fmt(interp.save.pricePerKwh, 2)} per kWh — {interp.save.priceSource}. {interp.save.assumptions.join(' ')}</p>
                </>
              ) : (
                <p className="ke-abcd-note">Needs the kWh and current charges from your bill.</p>
              )}
            </div>
          </div>
        </section>
    </>
  ) : null

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{CSS}</style>
      <CalcLayout
        inputs={inputs}
        results={results}
        detail={detail}
        summary={summary?.ok ? <>{fmt(summary.value.kwhPerDay, 1)} kWh a day · {money(summary.value.amountDue)} due</> : undefined}
      />

      <BillHistory
        candidate={summary?.ok ? { periodStart: current.periodStart, periodEnd: current.periodEnd, kwh: summary.value.kwh, days: summary.value.days, currentCharges: n(current.currentCharges) ?? 0, readingType: current.readingType } : null}
        onCompare={(b: HistoryBill) => {
          setPrevious({ ...EMPTY, periodStart: b.periodStart, periodEnd: b.periodEnd, kwh: String(b.kwh), currentCharges: String(b.currentCharges), readingType: b.readingType })
          setShowPrev(true)
        }}
      />
    </div>
  )
}

function ReadSummary({ read, onDone }: { read: { checks: string[]; notes: string | null; fuelRate: number | null; flags: Flags }; onDone: () => void }) {
  const unsure = Object.values(read.flags).filter((x) => x && x.confidence !== 'high').length
  return (
    <div role="status" style={{ display: 'grid', gap: 6, padding: '12px 14px', borderRadius: 14, background: unsure || read.checks.length ? 'rgba(246,198,107,.08)' : 'rgba(62,207,142,.08)', border: `1px solid ${unsure || read.checks.length ? 'rgba(246,198,107,.35)' : 'rgba(62,207,142,.3)'}` }} data-testid="bill-read-summary">
      <strong style={{ color: 'var(--ke-ink-strong)', fontSize: 14 }}>{unsure ? `Filled in — please check the ${unsure} highlighted figure${unsure === 1 ? '' : 's'}` : 'Filled in from your bill — check it matches'}</strong>
      {read.checks.map((c) => (
        <span key={c} style={{ ...muted, fontSize: 13 }}>{c}</span>
      ))}
      {read.notes && <span style={{ ...muted, fontSize: 13 }}>{read.notes}</span>}
      {read.fuelRate != null && <span style={{ ...muted, fontSize: 13 }}>Fuel &amp; IPP rate on this bill: J${fmt(read.fuelRate, 4)} per kWh.</span>}
      <div>
        <button type="button" onClick={onDone} style={{ background: 'none', border: 0, padding: 0, color: 'var(--ke-accent-text)', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>
          Looks right — hide this
        </button>
      </div>
    </div>
  )
}

function SideBySide({ preview, children }: { preview: BillPreview | null; children: React.ReactNode }) {
  if (!preview) return <>{children}</>
  return (
    <div className="ke-sbs" data-testid="bill-side-by-side">
      <figure>
        {preview.url ? (
          <a href={preview.url} target="_blank" rel="noreferrer" title="Open full size">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview.url} alt="Your bill, as uploaded" />
          </a>
        ) : (
          <div className="ke-sbs-pdf">PDF: {preview.name}<br />Open it alongside to check each figure.</div>
        )}
        <figcaption>Your bill — check each figure against it, and correct anything before saving.</figcaption>
      </figure>
      <div>{children}</div>
    </div>
  )
}

const CSS = `
.ke-sbs{display:grid;grid-template-columns:minmax(0,300px) 1fr;gap:16px;align-items:start}
.ke-calc-main .ke-sbs{grid-template-columns:1fr}
@media (max-width:720px){.ke-sbs{grid-template-columns:1fr}}
.ke-sbs figure{margin:0;display:grid;gap:6px}
.ke-sbs img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;border:1px solid var(--ke-dark-hairline);background:#fff}
.ke-sbs figcaption{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-sbs-pdf{padding:18px;border-radius:12px;border:1px dashed var(--ke-dark-hairline);color:var(--ke-dark-text-muted);font-size:13px}
.ke-abcd{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}
.ke-abcd>div{padding:14px 16px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .03);border:1px solid var(--ke-dark-hairline)}
.ke-abcd h3{margin:0 0 6px;font-size:15px;color:var(--ke-ink-strong);display:flex;align-items:center;gap:8px}
.ke-abcd h3 span{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:999px;background:var(--ke-green-500);color:#0d1714;font-size:12px;font-weight:800}
.ke-abcd ul{margin:0;padding-left:18px;display:grid;gap:5px;font-size:13.5px;color:var(--ke-dark-text);line-height:1.5}
.ke-abcd a{color:var(--ke-accent-text)}
.ke-abcd-note{margin:4px 0 6px;font-size:12.5px;color:var(--ke-dark-text-muted);line-height:1.5}
.ke-abcd thead td{font-size:12px;color:var(--ke-dark-text-muted)}
.ke-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.ke-tiles div{display:grid;gap:3px;padding:14px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid var(--ke-dark-hairline)}
.ke-tiles span{font-family:var(--font-display);font-weight:800;font-size:24px;color:var(--ke-ink-strong);letter-spacing:-.02em;white-space:nowrap}
.ke-tiles em{font-style:normal;font-size:13px;font-weight:600;color:var(--ke-dark-text-muted)}
.ke-tiles small{color:var(--ke-dark-text-muted);font-size:12.5px}
.ke-note{display:flex;gap:8px;align-items:flex-start;margin:0;padding:10px 12px;border-radius:12px;background:rgba(107,184,219,.08);border:1px solid rgba(107,184,219,.25);color:var(--ke-dark-text);font-size:13.5px;line-height:1.5}
.ke-note svg{flex:none;margin-top:2px;color:var(--ke-info-text)}
.ke-table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13.5px}
.ke-table td{padding:7px 0;border-bottom:1px solid var(--ke-dark-hairline);color:var(--ke-dark-text)}
.ke-table td:last-child{text-align:right;font-variant-numeric:tabular-nums}
.ke-table tr.is-total td{font-weight:700;color:var(--ke-ink-strong)}
.ke-effects{list-style:none;margin:0;padding:0;display:grid;gap:14px}
.ke-effects li{display:grid;gap:6px}
.ke-effects__head{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--ke-dark-text)}
.ke-effects__head strong{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums;color:var(--ke-ink-strong)}
.ke-effects__head strong.is-up svg{color:var(--ke-warn-text)}
.ke-effects__head strong.is-down svg{color:var(--ke-accent-text)}
.ke-effects__track{position:relative;height:10px;border-radius:999px;background:rgb(var(--ke-fg-rgb) / .05)}
.ke-effects__track::after{content:"";position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:rgb(var(--ke-fg-rgb) / .3)}
.ke-effects__track i{position:absolute;top:0;bottom:0;border-radius:4px}
.ke-effects__track i.is-up{background:var(--ke-sun-300)}
.ke-effects__track i.is-down{background:var(--ke-green-400)}
.ke-effects small{color:var(--ke-dark-text-muted);font-size:12.5px}
`
