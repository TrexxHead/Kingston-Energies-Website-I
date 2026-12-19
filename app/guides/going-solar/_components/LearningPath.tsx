'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, ArrowRight, ChevronDown } from 'lucide-react'
import { SOLAR_PATH, type Diagram, type Lesson } from '@/lib/guides/solarPath'
import { loadSavedEstimates } from '@/lib/solar/report'
import { PACK_KEYS, type BackupSummary } from '@/lib/storm/pack'

/**
 * Going Solar as an interactive pathway (audit §20.1). Progress (which
 * checks were answered correctly) stays in this browser. Each lesson's
 * action uses what the visitor has already saved elsewhere on the site.
 */

const KEY = 'ke-solar-learn-v1'
const fmt = (n: number, d = 0) => n.toLocaleString('en-JM', { maximumFractionDigits: d, minimumFractionDigits: d })

function DiagramView({ d }: { d: Diagram }) {
  if (d.kind === 'flow' || d.kind === 'timeline')
    return (
      <ol className={`ke-lp-flow${d.kind === 'timeline' ? ' ke-lp-flow--time' : ''}`} aria-label={d.kind === 'timeline' ? 'Stages in order' : 'How it connects'}>
        {d.steps.map((s, i) => (
          <li key={s}>
            {d.kind === 'timeline' && <span className="ke-lp-n">{i + 1}</span>}
            {s}
          </li>
        ))}
      </ol>
    )
  if (d.kind === 'flows')
    return (
      <div className="ke-lp-flows">
        {d.rows.map((r) => (
          <div key={r.label}>
            <strong>{r.label}</strong>
            <ol className="ke-lp-flow" aria-label={r.label}>
              {r.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    )
  if (d.kind === 'bars') {
    const max = Math.max(...d.items.map((x) => x.value))
    return (
      <div className="ke-lp-bars" role="img" aria-label={d.items.map((x) => `${x.label}: ${fmt(x.value, 1)} ${d.unit}`).join('; ')}>
        {d.items.map((x) => (
          <div key={x.label}>
            <span>{x.label}</span>
            <i style={{ width: `${Math.max(6, (x.value / max) * 100)}%` }} />
            <b>
              {fmt(x.value, x.value < 10 ? 1 : 0)} {d.unit}
            </b>
          </div>
        ))}
      </div>
    )
  }
  return (
    <dl className="ke-lp-label">
      {d.fields.map((f) => (
        <div key={f.k}>
          <dt>{f.k}</dt>
          <dd>
            <b>{f.v}</b>
            <small>{f.note}</small>
          </dd>
        </div>
      ))}
    </dl>
  )
}

export default function LearningPath() {
  const [done, setDone] = useState<Record<string, number>>({})
  const [open, setOpen] = useState<string | null>(SOLAR_PATH[0].id)
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [personal, setPersonal] = useState<{ estimate?: string; bill?: string; backup?: string }>({})

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
      if (saved && typeof saved === 'object') setDone(saved)
    } catch {
      /* storage off */
    }
    const p: typeof personal = {}
    const est = loadSavedEstimates()[0]
    if (est?.production) p.estimate = `Your saved estimate: ${fmt(est.system.kwp, 1)} kW making about ${fmt(est.production.base / 365, 0)} kWh a day on average.`
    try {
      const bills = JSON.parse(localStorage.getItem('ke-bill-history-v1') ?? '[]') as { kwh: number; periodEnd: string }[]
      const last = Array.isArray(bills) ? [...bills].filter((b) => b.kwh > 0).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).pop() : null
      if (last) p.bill = `Your last saved bill: ${fmt(last.kwh, 0)} kWh — about ${fmt(last.kwh / 30, 1)} kWh a day.`
      const bk = JSON.parse(localStorage.getItem(PACK_KEYS.summary) ?? 'null') as BackupSummary | null
      if (bk?.runtime) p.backup = `Your saved backup plan: ${bk.runtime}.`
    } catch {
      /* storage off */
    }
    setPersonal(p)
  }, [])

  const answer = (l: Lesson, i: number) => {
    setPicked((x) => ({ ...x, [l.id]: i }))
    if (i === l.quiz.answer) {
      const next = { ...done, [l.id]: Date.now() }
      setDone(next)
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* storage off */
      }
    }
  }
  const count = SOLAR_PATH.filter((l) => done[l.id]).length

  return (
    <section className="ke-gs-wrap" aria-labelledby="lp-h" data-testid="learning-path">
      <h2 id="lp-h" className="ke-gs-h2">Learn it properly — 12 short lessons</h2>
      <p className="ke-gs-note" style={{ marginTop: 0 }}>Each has a worked example, a picture, one question to check yourself and a next step for your home. Your progress stays in this browser.</p>
      <div className="ke-lp-progress" role="progressbar" aria-valuemin={0} aria-valuemax={SOLAR_PATH.length} aria-valuenow={count} aria-label={`${count} of ${SOLAR_PATH.length} lessons checked`} data-testid="lp-progress">
        <i style={{ width: `${(count / SOLAR_PATH.length) * 100}%` }} />
      </div>
      <p className="ke-lp-count">
        {count} of {SOLAR_PATH.length} checked
      </p>
      <ol className="ke-lp-list">
        {SOLAR_PATH.map((l, n) => {
          const isOpen = open === l.id
          const p = picked[l.id]
          return (
            <li key={l.id} data-testid={`lp-${l.id}`} data-done={!!done[l.id]}>
              <button type="button" className="ke-lp-head" aria-expanded={isOpen} aria-controls={`lp-body-${l.id}`} onClick={() => setOpen(isOpen ? null : l.id)}>
                <span className="ke-lp-num">{done[l.id] ? <Check size={15} aria-label="Checked" /> : n + 1}</span>
                <span>{l.title}</span>
                <ChevronDown size={18} aria-hidden style={{ marginLeft: 'auto', transform: isOpen ? 'rotate(180deg)' : undefined }} />
              </button>
              {isOpen && (
                <div id={`lp-body-${l.id}`} className="ke-lp-body">
                  {l.summary.map((s) => (
                    <p key={s.slice(0, 30)}>{s}</p>
                  ))}
                  <div className="ke-lp-two">
                    <div className="ke-lp-example">
                      <strong>Example: {l.example.title}</strong>
                      <ul>
                        {l.example.lines.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="ke-lp-diagram">
                      <DiagramView d={l.diagram} />
                    </div>
                  </div>
                  <fieldset className="ke-lp-quiz">
                    <legend>Check yourself: {l.quiz.q}</legend>
                    {l.quiz.options.map((o, i) => (
                      <label key={o} data-state={p === i ? (i === l.quiz.answer ? 'right' : 'wrong') : undefined}>
                        <input type="radio" name={`q-${l.id}`} checked={p === i} onChange={() => answer(l, i)} /> {o}
                      </label>
                    ))}
                    {p != null && (
                      <p role="status" className={p === l.quiz.answer ? 'ke-lp-right' : 'ke-lp-wrong'} data-testid={`lp-feedback-${l.id}`}>
                        {p === l.quiz.answer ? 'Right. ' : 'Not quite. '}
                        {l.quiz.why}
                      </p>
                    )}
                  </fieldset>
                  <div className="ke-lp-action">
                    {l.action.personal && personal[l.action.personal] && <p data-testid={`lp-personal-${l.id}`}>{personal[l.action.personal]}</p>}
                    <Link href={l.action.href}>
                      {l.action.label} <ArrowRight size={15} aria-hidden />
                    </Link>
                    {n < SOLAR_PATH.length - 1 && (
                      <button type="button" className="ke-lp-next" onClick={() => setOpen(SOLAR_PATH[n + 1].id)}>
                        Next lesson
                      </button>
                    )}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
