'use client'

import PasswordInput from '@/components/ui/PasswordInput'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { SignInWays as Ways } from '@/lib/auth/ways.server'
import { safeReturn, signInMessage } from '@/lib/auth/messages'
import AuthShell from '../_design-system/AuthShell'
import EmailCodeForm from '../_design-system/EmailCodeForm'
import SignInWays from '../_design-system/SignInWays'
import ResendVerificationLink from '../_design-system/ResendVerificationLink'
import {
  authLabelStyle,
  authInputStyle,
  authSubmitStyle,
  authErrorStyle,
} from '../_design-system/authStyles'

export default function SignupForm({ ways }: { ways: Ways }) {
  // A code confirms the address in one step, so it's the default when e-mail is set up.
  const [mode, setMode] = useState<'password' | 'code'>(ways.emailCode ? 'code' : 'password')
  const router = useRouter()
  const home = safeReturn(useSearchParams().get('callbackUrl')) ?? '/hub'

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
      {/* A passkey belongs to an account, so there's nothing to sign in to yet; it's offered once the account exists. */}
      <SignInWays ways={{ ...ways, passkey: false }} callbackUrl={home} onError={(code) => setError(signInMessage(code))} onDone={() => router.push(home)} />

      {error && <div role="alert" style={authErrorStyle}>{error}</div>}

      {mode === 'code' ? <EmailCodeForm askName onDone={() => router.push(home)} /> : <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="su-1" style={authLabelStyle}>Name</label>
          <input
            id="su-1" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required style={authInputStyle} />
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
            autoComplete="email"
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
            autoComplete="new-password"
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
      </form>}
      {ways.emailCode && (
        <div className="ke-auth-foot">
          <button type="button" className="ke-auth-link" onClick={() => { setError(''); setMode(mode === 'code' ? 'password' : 'code') }}>
            {mode === 'code' ? 'Use a password instead' : 'Email me a code instead'}
          </button>
        </div>
      )}
    </AuthShell>
  )
}
