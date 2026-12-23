'use client'

import PasswordInput from '@/components/ui/PasswordInput'
import { useState } from 'react'
import Link from 'next/link'
import AuthShell from '../_design-system/AuthShell'
import GoogleButton, { GOOGLE_SIGN_IN } from '../_design-system/GoogleButton'
import ResendVerificationLink from '../_design-system/ResendVerificationLink'
import {
  authLabelStyle,
  authInputStyle,
  authSubmitStyle,
  authErrorStyle,
  authDividerStyle,
} from '../_design-system/authStyles'

export default function SignupPage() {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    const response = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, username: username.trim() || undefined, email, password }),
    })

    setSubmitting(false)

    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      setError(body.error ?? 'Something went wrong. Please try again.')
      return
    }

    setSentTo(email)
  }

  if (sentTo) {
    return (
      <AuthShell
        title="Check your inbox"
        subtitle={`We sent a confirmation link to ${sentTo}.`}
        footer={
          <>
            Already confirmed?{' '}
            <Link href="/login" style={{ color: 'var(--ke-accent-text)' }}>
              Sign in
            </Link>
          </>
        }
      >
        <p style={{ fontSize: 14, color: 'var(--ke-dark-text-muted)', lineHeight: 1.6 }}>
          Click the link in that email to activate your account, then come back and sign in.
          Didn&apos;t get it? Check spam, or{' '}
          <ResendVerificationLink email={sentTo} />.
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create account"
      subtitle="Join Kingston Energies for order tracking, device registration and rewards."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" style={{ color: 'var(--ke-accent-text)' }}>
            Sign in
          </Link>
        </>
      }
    >
      {GOOGLE_SIGN_IN && (
        <>
          <GoogleButton />

          <div style={authDividerStyle}>
            <div style={{ flex: 1, height: 1, background: 'var(--ke-dark-hairline)' }} />
            or
            <div style={{ flex: 1, height: 1, background: 'var(--ke-dark-hairline)' }} />
          </div>
        </>
      )}

      {error && <div style={authErrorStyle}>{error}</div>}

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="su-1" style={authLabelStyle}>Name</label>
          <input
            id="su-1" value={name} onChange={(e) => setName(e.target.value)} required style={authInputStyle} />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="su-2" style={authLabelStyle}>Username <span style={{ color: 'var(--ke-dark-text-muted)', fontWeight: 400 }}>(optional, sign in with this or your email)</span></label>
          <input
            id="su-2"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. jowayne876"
            autoCapitalize="none"
            autoCorrect="off"
            minLength={3}
            maxLength={30}
            style={authInputStyle}
          />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="su-3" style={authLabelStyle}>Email</label>
          <input
            id="su-3"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={authInputStyle}
          />
        </div>

        <div>
          <label htmlFor="su-4" style={authLabelStyle}>Password</label>
          <PasswordInput
            id="su-4"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            style={authInputStyle}
          />
        </div>

        <button type="submit" disabled={submitting} style={authSubmitStyle}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}
