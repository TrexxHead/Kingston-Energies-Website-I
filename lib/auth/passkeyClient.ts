import { signIn } from 'next-auth/react'
import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser'

const cancelled = (e: unknown) => e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError')

/** Resolves to null when signed in, otherwise an error code. */
export async function signInWithPasskey(): Promise<string | null> {
  if (!browserSupportsWebAuthn()) return 'PASSKEY_UNSUPPORTED'
  try {
    const res = await fetch('/api/auth/passkey-options', { method: 'POST' })
    if (!res.ok) return res.status === 429 ? 'TOO_MANY' : 'SIGN_IN_UNAVAILABLE'
    const response = await startAuthentication({ optionsJSON: await res.json() })
    const r = await signIn('passkey', { response: JSON.stringify(response), redirect: false })
    if (!r) return 'SIGN_IN_UNAVAILABLE'
    return r.error ? (r.error === 'CredentialsSignin' ? 'PASSKEY_UNKNOWN' : r.error) : null
  } catch (e) {
    return cancelled(e) ? 'CANCELLED' : 'SIGN_IN_UNAVAILABLE'
  }
}

/** Resolves to null when saved, '' when the person backed out, otherwise a message to show. */
export async function addPasskey(): Promise<string | null> {
  if (!browserSupportsWebAuthn()) return 'This browser can’t save passkeys. Try your phone, or a current version of Chrome, Safari or Edge.'
  const failed = 'That passkey couldn’t be saved. Please try again.'
  try {
    const res = await fetch('/api/account/passkeys/options', { method: 'POST' })
    if (!res.ok) return (await res.json().catch(() => null))?.error ?? failed
    const response = await startRegistration({ optionsJSON: await res.json() })
    const saved = await fetch('/api/account/passkeys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(response) })
    return saved.ok ? null : ((await saved.json().catch(() => null))?.error ?? failed)
  } catch (e) {
    if (e instanceof WebAuthnError && e.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return 'This device already has a passkey for your account.'
    return cancelled(e) ? '' : failed
  }
}
