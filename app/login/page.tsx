'use client'

import PasswordInput from '@/components/ui/PasswordInput'
import { Suspense, useState } from 'react'
import { signIn, getSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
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

const OAUTH_ERROR_MESSAGE =
  'Google sign-in isn\'t configured yet. Please use email and password, or try again later.'
const ACCOUNT_DELETED_MESSAGE = 'This account has been deleted. Contact us if you\'d like it reinstated.'

const VERIFY_BANNERS: Record<string, { tone: 'ok' | 'err'; text: string }> = {
  success: { tone: 'ok', text: 'Email confirmed. You can sign in now.' },
  expired: { tone: 'err', text: 'That verification link expired. Sign in to request a new one.' },
  invalid: { tone: 'err', text: 'That verification link is invalid. Sign in to request a new one.' },
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const searchParams = useSearchParams()
  const verifyBanner = searchParams.get('verify')
  const [error, setError] = useState(() => {
    const err = searchParams.get('error')
    if (!err) return ''
    return err === 'ACCOUNT_DELETED' ? ACCOUNT_DELETED_MESSAGE : OAUTH_ERROR_MESSAGE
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
    } else if (result?.error === 'ACCOUNT_DELETED') {
      setError(ACCOUNT_DELETED_MESSAGE)
      setSubmitting(false)
    } else if (result?.error) {
      setError(result.error === 'SIGN_IN_UNAVAILABLE' ? 'Sign-in isn’t working right now, and it’s not your password. Please try again in a few minutes.' : 'Invalid email or password')
      setSubmitting(false)
    } else {
      // Route admins straight to the dashboard; everyone else back to where
      // they came from (same-site paths only), or their hub.
      const session = await getSession()
      const role = session?.user?.role
      const back = searchParams.get('callbackUrl')
      const safeBack = back && back.startsWith('/') && !back.startsWith('//') && !back.startsWith('/\\') ? back : null
      router.push(role === 'ADMIN' || role === 'SUPER_ADMIN' ? '/admin/dashboard' : safeBack ?? '/hub')
    }
  }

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

      {error && <div style={authErrorStyle}>{error}</div>}

      <form onSubmit={handleSubmit}>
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
      </form>
    </AuthShell>
  )
}
