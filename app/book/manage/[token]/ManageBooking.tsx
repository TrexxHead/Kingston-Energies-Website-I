'use client'

import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { card, label, input, muted, h2, Btn } from '@/app/my-energy/_components/ui'
import WhatsAppButton from '@/components/WhatsAppButton'
import { WINDOWS, WINDOW_LABEL, type BookingWindow, type DaySlots } from '@/lib/bookings/config'
import HoldButton from '@/components/motion/HoldButton'

interface Data {
  booking: { bookingNo: string; serviceName: string; date: string; window: BookingWindow; status: string; depositAmount: number; depositStatus: string }
  block: string | null
  blockText: string | null
  days: DaySlots[]
  depositTerms: string
}
const dayLabel = (d: string, long = false) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-JM', { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', timeZone: 'UTC' })
const STATUS: Record<string, string> = { requested: 'Requested — we’ll call to confirm', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' }

/** Move, cancel or add a booked visit to a calendar (audit §21.4). */
export default function ManageBooking({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [mode, setMode] = useState<'view' | 'move' | 'cancel'>('view')
  const [date, setDate] = useState('')
  const [win, setWin] = useState<BookingWindow | ''>('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const load = () =>
    fetch(`/api/bookings/manage/${token}`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error ?? 'We couldn’t load this booking.')
        setData(d)
        setErr(null)
      })
      .catch((e: Error) => setErr(e.message))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function send(body: object, ok: string) {
    setBusy(true)
    setNote(null)
    const r = await fetch(`/api/bookings/manage/${token}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (!r?.ok) {
      setNote(d?.error ?? 'That didn’t go through — please try again.')
      if (r?.status === 409) load()
      return
    }
    setNote([ok, d.depositNote].filter(Boolean).join(' '))
    setMode('view')
    setDate('')
    setWin('')
    load()
  }

  if (err) return <p role="alert" style={{ ...card, color: 'var(--ke-ink-strong)', margin: 0 }} data-testid="bm-error">{err} If you need help, call or WhatsApp us.</p>
  if (!data) return <p style={muted}>Loading your booking…</p>
  const b = data.booking
  const day = data.days.find((d) => d.date === date)

  return (
    <div style={{ display: 'grid', gap: 16 }} data-testid="booking-manage">
      <style>{CSS}</style>
      <section style={{ ...card, display: 'grid', gap: 8 }}>
        <h2 style={h2}>{b.serviceName}</h2>
        <p style={{ margin: 0, color: 'var(--ke-ink-strong)', fontSize: 17 }} data-testid="bm-when">{dayLabel(b.date, true)}, {WINDOW_LABEL[b.window].toLowerCase()}</p>
        <p style={{ ...muted, margin: 0 }}>Reference {b.bookingNo} · <span data-testid="bm-status">{STATUS[b.status] ?? b.status}</span></p>
        {b.depositAmount > 0 && <p style={{ ...muted, margin: 0 }}>Deposit J${b.depositAmount.toLocaleString('en-JM')} — {b.depositStatus === 'paid' ? 'paid' : b.depositStatus === 'refunded' ? 'refunded' : 'not yet paid'}.</p>}
        {note && <p role="status" style={{ margin: 0, color: 'var(--ke-accent-text)', fontWeight: 600 }} data-testid="bm-note">{note}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          {b.status !== 'cancelled' && (
            <a className="ke-bm-link" href={`/api/bookings/manage/${token}?format=ics`} data-testid="bm-ics">
              <CalendarPlus size={16} aria-hidden /> Add to calendar (with reminders)
            </a>
          )}
          <WhatsAppButton text={`Hi, about my booking ${b.bookingNo}`} label="WhatsApp us" />
        </div>
        {data.blockText ? (
          <p style={{ ...muted, margin: 0 }} data-testid="bm-blocked">{data.blockText}</p>
        ) : (
          mode === 'view' && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn onClick={() => setMode('move')}>Move to another day</Btn>
              <Btn variant="danger" onClick={() => setMode('cancel')}>Cancel the visit</Btn>
            </div>
          )
        )}
      </section>

      {mode === 'move' && !data.block && (
        <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="bm-move" data-testid="bm-move">
          <h2 id="bm-move" style={h2}>Choose a new day and time</h2>
          {data.days.length === 0 ? (
            <p style={muted}>No other days are open right now. Call or WhatsApp us and we’ll find a time.</p>
          ) : (
            <>
              <div className="ke-bm-days" role="radiogroup" aria-label="Day">
                {data.days.map((d) => (
                  <button type="button" key={d.date} role="radio" aria-checked={d.date === date} className={`ke-bm-day${d.date === date ? ' is-on' : ''}`} onClick={() => { setDate(d.date); setWin('') }}>
                    {dayLabel(d.date)}
                  </button>
                ))}
              </div>
              {day && (
                <div className="ke-bm-days" role="radiogroup" aria-label="Time">
                  {WINDOWS.map((w) => {
                    const current = day.date === b.date && w === b.window
                    // The customer's own place still counts as taken in the totals, so it shows as theirs, not full.
                    const left = day.remaining[w]
                    return (
                      <button type="button" key={w} role="radio" aria-checked={win === w} disabled={current || left === 0} className={`ke-bm-day${win === w ? ' is-on' : ''}`} onClick={() => setWin(w)}>
                        {WINDOW_LABEL[w]} {current ? '— your current time' : left === 0 ? '— full' : left === 1 ? '— last place' : ''}
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Btn disabled={!date || !win || busy} onClick={() => send({ action: 'reschedule', date, window: win }, 'Moved. We’ve let the team know.')}>{busy ? 'Moving…' : 'Move my visit'}</Btn>
            <Btn variant="ghost" onClick={() => setMode('view')}>Keep the current time</Btn>
          </div>
        </section>
      )}

      {mode === 'cancel' && !data.block && (
        <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="bm-cancel" data-testid="bm-cancel">
          <h2 id="bm-cancel" style={h2}>Cancel this visit?</h2>
          {b.depositAmount > 0 && b.depositStatus === 'paid' && <p style={{ ...muted, margin: 0 }}>You’ve paid a deposit. {data.depositTerms || 'We’ll contact you about it.'}</p>}
          <div>
            <label htmlFor="bm-reason" style={label}>Reason (optional — helps us improve)</label>
            <textarea id="bm-reason" style={{ ...input, height: 72, paddingTop: 10 }} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <HoldButton disabled={busy} onConfirm={() => send({ action: 'cancel', reason: reason || undefined }, 'Cancelled. We’ve let the team know.')}>{busy ? 'Cancelling…' : 'Hold to cancel the visit'}</HoldButton>
            <Btn variant="ghost" onClick={() => setMode('view')}>Keep my booking</Btn>
          </div>
        </section>
      )}
      <p style={{ ...muted, margin: 0 }}>This page is private to you — anyone with the link can change the booking, so don’t share it.</p>
    </div>
  )
}

const CSS = `
.ke-bm-days{display:flex;flex-wrap:wrap;gap:8px}
.ke-bm-day{min-height:44px;padding:0 14px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .16);background:transparent;color:var(--ke-ink-strong);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
.ke-bm-day.is-on{background:var(--ke-green-500);border-color:var(--ke-green-500);color:#0d1714}
.ke-bm-day:disabled{opacity:.45;cursor:not-allowed}
.ke-bm-link{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);color:var(--ke-ink-strong);text-decoration:none;font-weight:600;font-size:14px}
`
