'use client'

import PasswordInput from '@/components/ui/PasswordInput'
import { useState } from 'react'
import { signIn, getSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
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

const VERIFY_BANNERS: Record<string, { tone: 'ok' | 'err'; text: string }> = {
  success: { tone: 'ok', text: 'Email confirmed. You can sign in now.' },
  expired: { tone: 'err', text: 'That verification link expired. Sign in to request a new one.' },
  invalid: { tone: 'err', text: 'That verification link is invalid. Sign in to request a new one.' },
}

/** `confirming` is the address Microsoft gave, when a first Microsoft sign-in is waiting for its e-mail to be confirmed. */
export default function LoginForm({ ways, confirming }: { ways: Ways; confirming: string | null }) {
  const [mode, setMode] = useState<'password' | 'code'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const searchParams = useSearchParams()
  const verifyBanner = searchParams.get('verify')
  const [error, setError] = useState(() => {
    const err = searchParams.get('error')
    return err ? signInMessage(err) : ''
  })
  const [unverified, setUnverified] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setUnverified(false)
    setSubmitting(true)

    const result = await signIn('credentials', { email, password, redirect: false })

    if (result?.error === 'EMAIL_NOT_VERIFIED') {
      setUnverified(true)
      setSubmitting(false)
    } else if (!result || result.error) {
      setError(signInMessage(result?.error ?? 'SIGN_IN_UNAVAILABLE', 'Invalid email or password'))
      setSubmitting(false)
    } else await finish()
  }

  // Admins go straight to the dashboard; everyone else back to where they came from (same-site paths only), or their hub.
  const back = safeReturn(searchParams.get('callbackUrl'))
  const finish = async () => {
    const role = (await getSession())?.user?.role
    router.push(role === 'ADMIN' || role === 'SUPER_ADMIN' ? '/admin/dashboard' : back ?? '/hub')
  }

  if (confirming !== null)
    return (
      <AuthShell
        title="Confirm your email"
        subtitle="Microsoft doesn’t confirm email addresses for us, so we’ll send you a code. You only do this once."
        footer={<Link href="/login" style={{ color: 'var(--ke-accent-text)' }}>Sign in another way</Link>}
      >
        <EmailCodeForm link initialEmail={confirming} onDone={finish} />
      </AuthShell>
    )

  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back to your Kingston Energies account."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href="/signup" style={{ color: 'var(--ke-accent-text)' }}>
            Create one
          </Link>
        </>
      }
    >
      <SignInWays ways={ways} callbackUrl={back ?? '/hub'} onError={(code) => setError(signInMessage(code))} onDone={finish} />

      {!error && !unverified && verifyBanner && VERIFY_BANNERS[verifyBanner] && (
        <div
          style={
            VERIFY_BANNERS[verifyBanner].tone === 'ok'
              ? { ...authErrorStyle, background: 'var(--ke-green-950, rgba(52,168,83,.12))', color: 'var(--ke-green-400)' }
              : authErrorStyle
          }
        >
          {VERIFY_BANNERS[verifyBanner].text}
        </div>
      )}

      {unverified && (
        <div style={authErrorStyle}>
          Confirm your email before signing in. <ResendVerificationLink email={email} />
        </div>
      )}

      {error && <div role="alert" style={authErrorStyle}>{error}</div>}

      {mode === 'code' ? <EmailCodeForm initialEmail={email.includes('@') ? email : ''} onDone={finish} /> : <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="login-id" style={authLabelStyle}>Email or username</label>
          <input
            id="login-id"
            autoComplete="username"
            type="text"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoCapitalize="none"
            autoCorrect="off"
            style={authInputStyle}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <label htmlFor="login-pw" style={authLabelStyle}>Password</label>
            <Link href="/forgot-password" style={{ fontSize: 12.5, color: 'var(--ke-accent-text)' }}>
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-pw"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={authInputStyle}
          />
        </div>

        <button type="submit" disabled={submitting} style={authSubmitStyle}>
          {submitting ? 'Signing in…' : 'Sign in'}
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
