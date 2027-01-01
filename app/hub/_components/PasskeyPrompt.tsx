'use client'

import { useEffect, useState } from 'react'
import { KeyRound, X } from 'lucide-react'
import { addPasskey } from '@/lib/auth/passkeyClient'
import { hubCard } from './ui'

const KEY = 'ke-passkey-prompt'
const done = () => {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* private browsing: it may ask again */
  }
}

/** Offers a passkey once per device, to people whose account has none, on devices that can unlock with a face, finger or PIN. */
export default function PasskeyPrompt() {
  const [state, setState] = useState<'off' | 'ask' | 'busy' | 'added'>('off')
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        if (localStorage.getItem(KEY) || !(await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.())) return
        const res = await fetch('/api/account/passkeys')
        const d = res.ok ? await res.json() : null
        if (live && d?.ready && !d.passkeys.length) setState('ask')
      } catch {
        /* nothing to offer */
      }
    })()
    return () => {
      live = false
    }
  }, [])

  if (state === 'off') return null
  const add = async () => {
    setError('')
    setState('busy')
    const problem = await addPasskey()
    if (problem === null) {
      done()
      setState('added')
    } else {
      setError(problem)
      setState('ask')
    }
  }
  return (
    <section aria-label="Passkey" style={{ ...hubCard, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 16 }}>
      <KeyRound size={22} aria-hidden style={{ flex: 'none', color: 'var(--color-primary-strong)' }} />
      <div style={{ flex: '1 1 220px' }} role="status">
        <strong style={{ fontSize: 15 }}>{state === 'added' ? 'Passkey added' : 'Skip the password next time'}</strong>
        <p style={{ margin: '2px 0 0', fontSize: 13.5, lineHeight: 1.5, color: error ? 'var(--color-danger)' : 'var(--color-text-muted)' }}>
          {error || (state === 'added' ? 'Choose “Sign in with a passkey” when you come back.' : 'Sign in with your face, fingerprint or device PIN.')}
        </p>
      </div>
      {state !== 'added' && (
        <button type="button" onClick={add} disabled={state === 'busy'} style={{ height: 44, padding: '0 20px', border: 0, borderRadius: 999, background: 'var(--color-primary)', color: 'var(--color-primary-contrast)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap', cursor: 'pointer' }}>
          {state === 'busy' ? 'Waiting…' : 'Add a passkey'}
        </button>
      )}
      <button type="button" aria-label="Dismiss" onClick={() => { done(); setState('off') }} style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, border: 0, borderRadius: 999, background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer' }}>
        <X size={18} aria-hidden />
      </button>
    </section>
  )
}
