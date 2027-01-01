'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { KeyRound } from 'lucide-react'
import type { SignInWays as Ways } from '@/lib/auth/ways.server'
import { signInWithPasskey } from '@/lib/auth/passkeyClient'
import './auth-ui.css'

/** "Continue with…" buttons for whatever is set up. Renders nothing if none is. */
export default function SignInWays({ ways, callbackUrl, onError, onDone }: { ways: Ways; callbackUrl: string; onError: (code: string) => void; onDone: () => void }) {
  const [busy, setBusy] = useState('')
  if (!ways.google && !ways.microsoft && !ways.passkey) return null

  const provider = (id: 'google' | 'azure-ad') => {
    setBusy(id)
    void signIn(id, { callbackUrl }).catch(() => {
      setBusy('')
      onError('SIGN_IN_UNAVAILABLE')
    })
  }
  const passkey = async () => {
    setBusy('passkey')
    const error = await signInWithPasskey()
    if (!error) return onDone()
    setBusy('')
    if (error !== 'CANCELLED') onError(error)
  }

  return (
    <>
      <div className="ke-auth-ways">
        {ways.google && (
          <button type="button" className="ke-auth-way" disabled={!!busy} onClick={() => provider('google')}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
              <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.87 2.69-6.62z" />
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
              <path fill="#FBBC05" d="M3.96 10.71A5.4 5.4 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l3-2.33z" />
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
            </svg>
            Continue with Google
          </button>
        )}
        {ways.microsoft && (
          <button type="button" className="ke-auth-way" disabled={!!busy} onClick={() => provider('azure-ad')}>
            <svg width="17" height="17" viewBox="0 0 21 21" aria-hidden>
              <path fill="#f25022" d="M1 1h9v9H1z" /><path fill="#7fba00" d="M11 1h9v9h-9z" /><path fill="#00a4ef" d="M1 11h9v9H1z" /><path fill="#ffb900" d="M11 11h9v9h-9z" />
            </svg>
            Continue with Microsoft
          </button>
        )}
        {ways.passkey && (
          <button type="button" className="ke-auth-way" disabled={!!busy} onClick={passkey}>
            <KeyRound size={18} aria-hidden /> {busy === 'passkey' ? 'Waiting for your device…' : 'Sign in with a passkey'}
          </button>
        )}
      </div>
      <div className="ke-auth-or">or</div>
    </>
  )
}
