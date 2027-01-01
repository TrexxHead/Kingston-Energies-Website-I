'use client'

import { useEffect, useState } from 'react'
import { card, muted, h2, input } from '@/app/my-energy/_components/ui'
import { CalendarPlus, BellRing, ChevronDown } from 'lucide-react'
import { NET_BILLING_STEPS, DOCUMENTS } from './steps'
import { followUpIcs } from '@/lib/netBilling/ics'

/**
 * The visitor's own record of where they are — kept in this browser. It is
 * not JPS's status: we can't see JPS's systems and never claim to.
 */
const KEY = 'ke-net-billing-tracker-v1'
const DOCS_KEY = 'ke-net-billing-docs-v1'
type Entry = { done: boolean; date: string; note: string; followUp?: string }

export default function NetBillingTracker() {
  const [state, setState] = useState<Record<string, Entry>>({})
  const [docs, setDocs] = useState<Record<string, boolean>>({})
  const [today, setToday] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    try {
      setState(JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {})
      setDocs(JSON.parse(localStorage.getItem(DOCS_KEY) ?? '{}') ?? {})
    } catch {
      /* storage unavailable */
    }
    setToday(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Jamaica' }))
  }, [])
  const toggleDoc = (id: string, on: boolean) => {
    const next = { ...docs, [id]: on }
    setDocs(next)
    try {
      localStorage.setItem(DOCS_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  const downloadIcs = (title: string, e: Entry) => {
    if (!e.followUp) return
    const url = URL.createObjectURL(new Blob([followUpIcs(title, e.followUp, e.note)], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `net-billing-follow-up-${e.followUp}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const update = (id: string, patch: Partial<Entry>) => {
    const blank: Entry = { done: false, date: '', note: '' }
    const next = { ...state, [id]: { ...blank, ...state[id], ...patch } }
    setState(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  const done = NET_BILLING_STEPS.filter((s) => state[s.id]?.done).length
  const current = NET_BILLING_STEPS.find((s) => !state[s.id]?.done)
  // Follow-ups due within a week, or overdue, on steps not yet done.
  const soon = today ? new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10) : ''
  const due = NET_BILLING_STEPS.filter((s) => !state[s.id]?.done && state[s.id]?.followUp && state[s.id]!.followUp! <= soon).map((s) => ({ s, when: state[s.id]!.followUp!, overdue: state[s.id]!.followUp! < today }))
  const docsDone = DOCUMENTS.filter((d) => docs[d.id]).length

  return (
    <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="nb-track">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <h2 id="nb-track" style={h2}>The steps, and where you are</h2>
        <span style={muted} aria-live="polite">
          {done} of {NET_BILLING_STEPS.length} steps done{current ? ` · next: ${current.title.toLowerCase()}` : ' · all done'}
        </span>
      </div>
      <p style={{ ...muted, margin: 0 }}>Your own notes, saved in this browser. For the status of an application, ask JPS — we can’t see their systems.</p>
      {due.length > 0 && (
        <div className="ke-nb-due" role="status" data-testid="nb-due">
          <BellRing size={16} aria-hidden />
          <div>
            {due.map(({ s, when, overdue }) => (
              <div key={s.id}>
                <strong>{overdue ? 'Overdue' : 'Coming up'}:</strong> follow up on “{s.title}” — {new Date(`${when}T12:00:00`).toLocaleDateString('en-JM', { dateStyle: 'medium' })}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="ke-nb-bar" role="img" aria-label={`${done} of ${NET_BILLING_STEPS.length} steps done`}>
        {NET_BILLING_STEPS.map((s) => <i key={s.id} data-on={!!state[s.id]?.done || undefined} data-now={current?.id === s.id || undefined} />)}
      </div>
      <ol className="ke-nb-list">
        {NET_BILLING_STEPS.map((s, i) => {
          const e = state[s.id]
          const shown = openId ? openId === s.id : current?.id === s.id
          return (
            <li key={s.id} className={e?.done ? 'is-done' : current?.id === s.id ? 'is-current' : ''}>
              <label className="ke-nb-head">
                <input type="checkbox" checked={!!e?.done} onChange={(ev) => update(s.id, { done: ev.target.checked, date: ev.target.checked && !e?.date ? new Date().toISOString().slice(0, 10) : e?.date ?? '' })} />
                <span>
                  <strong>
                    {i + 1}. {s.title}
                  </strong>
                  {shown && <small>{s.outcome}</small>}
                </span>
              </label>
              <button type="button" className="ke-nb-open" aria-expanded={shown} aria-label={`${shown ? 'Hide' : 'Show'} step ${i + 1}, ${s.title}`} onClick={() => setOpenId(shown ? 'none' : s.id)}><ChevronDown size={17} aria-hidden /></button>
              {shown && <p className="ke-nb-body">{s.body}</p>}
              {shown && (
                <div className="ke-nb-fields">
                  <input aria-label={`${s.title}: date`} type="date" style={input} value={e?.date ?? ''} onChange={(ev) => update(s.id, { date: ev.target.value })} />
                  <input aria-label={`${s.title}: notes`} style={input} placeholder="Reference number, who you spoke to…" maxLength={200} value={e?.note ?? ''} onChange={(ev) => update(s.id, { note: ev.target.value })} />
                  {!e?.done && (
                    <>
                      <label style={{ ...muted, fontSize: 12.5, alignSelf: 'center' }} htmlFor={`nb-fu-${s.id}`}>Remind me to follow up</label>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input id={`nb-fu-${s.id}`} type="date" style={input} value={e?.followUp ?? ''} onChange={(ev) => update(s.id, { followUp: ev.target.value })} />
                        {e?.followUp && (
                          <button type="button" className="ke-nb-ics" onClick={() => downloadIcs(s.title, e)} aria-label={`Add the ${s.title} follow-up to my calendar`} data-testid={`nb-ics-${s.id}`}>
                            <CalendarPlus size={15} aria-hidden /> Calendar
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="ke-nb-docs" data-testid="nb-docs">
        <h3>
          Documents <span>({docsDone} of {DOCUMENTS.length} ready)</span>
        </h3>
        <p style={{ ...muted, margin: 0, fontSize: 13 }}>Commonly asked for — confirm the current list with JPS before you apply.</p>
        <ul>
          {DOCUMENTS.map((d) => (
            <li key={d.id}>
              <label>
                <input type="checkbox" checked={!!docs[d.id]} onChange={(ev) => toggleDoc(d.id, ev.target.checked)} /> {d.label} <small>— {d.from}</small>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
