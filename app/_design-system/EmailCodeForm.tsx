'use client'

import { useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'
import { signInMessage } from '@/lib/auth/messages'
import { authErrorStyle, authInputStyle, authLabelStyle, authSubmitStyle } from './authStyles'
import './auth-ui.css'

const RESEND_S = 30

/** Asks for an e-mail address, sends a six-digit code, and signs in (or signs up) with it. */
export default function EmailCodeForm({ initialEmail = '', askName = false, link = false, onDone }: { initialEmail?: string; askName?: boolean; link?: boolean; onDone: () => void }) {
  const [email, setEmail] = useState(initialEmail)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const box = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (sent) box.current?.focus()
  }, [sent])
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const send = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await fetch('/api/auth/email-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      if (!res.ok) setError((await res.json().catch(() => null))?.error ?? 'We couldn’t send the code. Please try again.')
      else {
        setCode('')
        setSent(true)
        setWait(RESEND_S)
      }
    } catch {
      setError('We couldn’t reach the site. Check your connection and try again.')
    }
    setBusy(false)
  }

  const check = async (value: string) => {
    if (busy) return
    if (value.length !== 6) return setError('Enter all six digits.')
    setError('')
    setBusy(true)
    const r = await signIn('email-code', { email, code: value, name, link: link ? '1' : '', redirect: false }).catch(() => null)
    if (r && !r.error) return onDone()
    setBusy(false)
    setCode('')
    setError(!r ? signInMessage('SIGN_IN_UNAVAILABLE') : signInMessage(r.error!, 'That code isn’t right, or it has expired. Check it, or send a new one.'))
    box.current?.focus()
  }

  const alert = error && <div role="alert" style={authErrorStyle}>{error}</div>

  if (sent)
    return (
      <form onSubmit={(e) => { e.preventDefault(); void check(code) }}>
        <p className="ke-auth-note" role="status">We sent a six-digit code to <b>{email}</b>. It works for 10 minutes. Not there? Check your spam folder.</p>
        {alert}
        <label htmlFor="code-box" style={authLabelStyle}>Code</label>
        <input
          ref={box}
          id="code-box"
          className="ke-auth-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          readOnly={busy}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6)
            setCode(v)
            if (v.length === 6 && v !== code) void check(v)
          }}
          style={authInputStyle}
        />
        <button type="submit" disabled={busy} style={authSubmitStyle}>{busy ? 'Checking…' : 'Continue'}</button>
        <div className="ke-auth-foot">
          <button type="button" className="ke-auth-link" disabled={busy || wait > 0} onClick={send}>{wait ? `Send again in ${wait}s` : 'Send a new code'}</button>
          <button type="button" className="ke-auth-link" disabled={busy} onClick={() => { setSent(false); setError('') }}>Change email</button>
        </div>
      </form>
    )

  return (
    <form onSubmit={(e) => { e.preventDefault(); void send() }}>
      {alert}
      {askName && (
        <div className="ke-auth-field">
          <label htmlFor="code-name" style={authLabelStyle}>Name</label>
          <input id="code-name" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required style={authInputStyle} />
        </div>
      )}
      <label htmlFor="code-email" style={authLabelStyle}>Email</label>
      <input id="code-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={authInputStyle} />
      <button type="submit" disabled={busy} style={authSubmitStyle}>{busy ? 'Sending…' : 'Email me a code'}</button>
    </form>
  )
}
