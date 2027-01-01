'use client'

import { useState } from 'react'
import { Phone, RotateCw } from 'lucide-react'
import WhatsAppButton from '@/components/WhatsAppButton'
import { PARISHES } from '@/lib/map/parishes'

/**
 * Shown when a live service can't load (booking calendar, installer
 * directory): says plainly what's unavailable, offers a retry, and takes a
 * callback request that keeps what the customer already chose (audit §21,
 * KE-008/KE-009). Works without an account; a phone number is enough.
 */
export default function CallbackRequest({
  context,
  title,
  reason,
  service,
  services,
  parish,
  onRetry,
  retryHref,
}: {
  context: 'booking' | 'installers' | 'business' | 'solar' | 'general'
  title: string
  reason: string
  service?: string
  /** Choices for "what do you need help with", when known. */
  services?: string[]
  parish?: string
  onRetry?: () => void
  retryHref?: string
}) {
  const [f, setF] = useState({ name: '', phone: '', email: '', service: service ?? '', parish: parish ?? '', propertyType: '', preferredTime: '', contactBy: 'call', note: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [msg, setMsg] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setState('sending')
    const res = await fetch('/api/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...f, context, email: f.email || undefined, service: f.service || undefined, parish: f.parish ? PARISHES.find((p) => p.id === f.parish)?.name ?? f.parish : undefined, propertyType: f.propertyType || undefined, preferredTime: f.preferredTime || undefined, note: f.note || undefined }),
    }).catch(() => null)
    const j = await res?.json().catch(() => ({}))
    if (res?.ok) setState('sent')
    else {
      setState('error')
      setMsg(j?.error ?? 'We couldn’t send that. Please call or WhatsApp us instead.')
    }
  }

  return (
    <section className="ke-cb" aria-labelledby="ke-cb-title" data-testid={`callback-${context}`}>
      <style>{CSS}</style>
      <h2 id="ke-cb-title">{title}</h2>
      <p className="ke-cb-muted">{reason}</p>
      {(onRetry || retryHref) && (
        onRetry ? (
          <button type="button" className="ke-cb-ghost" onClick={onRetry}><RotateCw size={14} aria-hidden /> Try again</button>
        ) : (
          <a className="ke-cb-ghost" href={retryHref}><RotateCw size={14} aria-hidden /> Try again</a>
        )
      )}
      {state === 'sent' ? (
        <p role="status" className="ke-cb-ok">Thanks — we’ve got your request and will contact you{f.preferredTime ? ` (${f.preferredTime.toLowerCase()})` : ''}. Nothing is booked or charged yet.</p>
      ) : (
        <form onSubmit={send} className="ke-cb-form">
          <h3>Leave your number</h3>
          <div className="ke-cb-row">
            <label>Name<input required minLength={2} value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <label>Phone<input required value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="876…" /></label>
          </div>
          <div className="ke-cb-row">
            {services && services.length ? (
              <label>What you need
                <select value={f.service} onChange={set('service')}>
                  <option value="">Choose…</option>
                  {services.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            ) : (
              <label>What you need<input value={f.service} onChange={set('service')} placeholder="e.g. solar survey, backup power" /></label>
            )}
            <label>Parish
              <select value={f.parish} onChange={set('parish')}>
                <option value="">Choose…</option>
                {PARISHES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </div>
          <details>
          <summary>Add more, if you like</summary>
          <div className="ke-cb-row">
            <label>Property
              <select value={f.propertyType} onChange={set('propertyType')}>
                <option value="">Choose…</option>
                {['House', 'Apartment / townhouse', 'Business premises', 'Farm', 'Other'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label>Best time to reach you
              <select value={f.preferredTime} onChange={set('preferredTime')}>
                <option value="">Any time</option>
                {['Weekday morning', 'Weekday afternoon', 'Weekday evening', 'Saturday'].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
          </div>
          <div className="ke-cb-row">
            <label>Contact me by
              <select value={f.contactBy} onChange={set('contactBy')}>
                <option value="call">Phone call</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">E-mail</option>
              </select>
            </label>
            <label>E-mail{f.contactBy === 'email' ? '' : ' (optional)'}<input type="email" required={f.contactBy === 'email'} value={f.email} onChange={set('email')} autoComplete="email" /></label>
          </div>
          <label>Anything else (optional)<textarea rows={2} maxLength={1000} value={f.note} onChange={set('note')} /></label>
          </details>
          {state === 'error' && <p role="alert" className="ke-cb-err">{msg}</p>}
          <div className="ke-cb-actions">
            <button type="submit" className="ke-cb-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Request a callback'}</button>
            <a className="ke-cb-ghost" href="tel:+18763389958"><Phone size={14} aria-hidden /> Call us</a>
            <WhatsAppButton text={`Hi Kingston Energies, I'd like help with ${f.service || 'an enquiry'}.`} style={{ height: 36 }} />
          </div>
        </form>
      )}
    </section>
  )
}

const CSS = `
.ke-cb{display:grid;gap:12px;padding:22px;border-radius:20px;background:rgb(var(--ke-fg-rgb) / .04);border:1px solid var(--ke-dark-hairline)}
.ke-cb details{display:grid;gap:12px}
.ke-cb details[open]>*+*{margin-top:12px}
.ke-cb summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font-weight:600;color:var(--ke-accent-text)}
.ke-cb h2{font-weight:700;font-family:var(--font-display);font-size:20px;color:var(--ke-ink-strong);margin:0}
.ke-cb h3{font-family:var(--font-display);font-weight:700;font-size:17px;color:var(--ke-ink-strong);margin:6px 0 0}
.ke-cb-muted{color:rgb(var(--ke-text-rgb) / .72);margin:0;line-height:1.6}
.ke-cb-form{display:grid;gap:12px}
.ke-cb-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:620px){.ke-cb-row{grid-template-columns:1fr}}
.ke-cb label{display:grid;gap:6px;font-size:13px;font-weight:600;color:rgb(var(--ke-text-rgb) / .85)}
.ke-cb input,.ke-cb select,.ke-cb textarea{min-height:44px;border-radius:12px;border:1px solid rgb(var(--ke-fg-rgb) / .18);background:rgb(var(--ke-bg-rgb) / .55);color:var(--ke-ink-strong);padding:8px 12px;font:inherit;font-weight:400}
.ke-cb select option{color:#111}
.ke-cb-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.ke-cb-primary{min-height:44px;padding:0 20px;border-radius:999px;border:0;background:var(--ke-green-400);color:#06210f;font-weight:700;cursor:pointer}
.ke-cb-primary:disabled{opacity:.6}
.ke-cb-ghost{display:inline-flex;align-items:center;gap:6px;justify-self:start;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--ke-green-400);color:var(--ke-accent-text);background:none;font-weight:600;font-size:14px;cursor:pointer;text-decoration:none}
.ke-cb-ok{color:var(--ke-accent-text);margin:0;font-weight:600}
.ke-cb-err{color:var(--ke-danger-text);margin:0}
`
