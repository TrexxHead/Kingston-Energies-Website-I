'use client'

import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import HoldButton from '@/components/motion/HoldButton'
import { addPasskey } from '@/lib/auth/passkeyClient'
import { hubH3 } from '../../_components/ui'

interface Row {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
}
const day = (d: string) => new Date(d).toLocaleDateString('en-JM', { day: 'numeric', month: 'short', year: 'numeric' })

/** The account's passkeys: add this device, remove an old one. Hidden until passkeys are set up on the site. */
export default function Passkeys() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/account/passkeys')
      if (!res.ok) throw new Error()
      const d = (await res.json()) as { ready: boolean; passkeys: Row[] }
      setRows(d.ready ? d.passkeys : null)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])
  useEffect(() => void load(), [load])

  const add = async () => {
    setMsg(null)
    setBusy(true)
    const problem = await addPasskey()
    setBusy(false)
    if (problem === null) {
      setMsg({ ok: true, text: 'Passkey added. Next time, choose “Sign in with a passkey”.' })
      void load()
    } else if (problem) setMsg({ ok: false, text: problem })
  }
  const remove = async (id: string) => {
    setMsg(null)
    const res = await fetch(`/api/account/passkeys?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null)
    setMsg(res?.ok ? { ok: true, text: 'Passkey removed. You can also delete it from your device’s password settings.' } : { ok: false, text: 'That passkey couldn’t be removed. Please try again.' })
    void load()
  }

  if (!rows && !failed) return null
  const quiet = { fontSize: 13, color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.6 } as const
  return (
    <div style={{ marginTop: 20, paddingTop: 18, borderTop: '1px solid var(--color-border)' }}>
      <h3 style={{ ...hubH3, fontSize: 14 }}>Passkeys</h3>
      <p style={{ ...quiet, marginBottom: 12 }}>Sign in with your face, fingerprint or device PIN instead of a password or code.</p>
      {failed && <p style={quiet}>Your passkeys couldn’t be loaded. <button type="button" onClick={load} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', color: 'var(--color-primary-strong)', textDecoration: 'underline', cursor: 'pointer' }}>Try again</button></p>}
      {rows && rows.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '0 0 12px', padding: 0 }}>
          {rows.map((k) => (
            <li key={k.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
              <KeyRound size={18} aria-hidden style={{ flex: 'none', color: 'var(--color-primary-strong)' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{k.name}</div>
                <p style={quiet}>Added {day(k.createdAt)}{k.lastUsedAt ? `, last used ${day(k.lastUsedAt)}` : ', not used yet'}</p>
              </div>
              <HoldButton ariaLabel={`Hold to remove the passkey on ${k.name}`} onConfirm={() => remove(k.id)}><Trash2 size={15} aria-hidden /> Remove</HoldButton>
            </li>
          ))}
        </ul>
      )}
      {msg && <p role="status" style={{ ...quiet, marginBottom: 12, color: msg.ok ? 'var(--color-primary-strong)' : 'var(--color-danger)' }}>{msg.text}</p>}
      {rows && (
        <button type="button" onClick={add} disabled={busy} style={{ height: 44, padding: '0 20px', borderRadius: 999, border: '1px solid var(--color-border-strong)', background: 'transparent', color: 'var(--color-text)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap', cursor: 'pointer' }}>
          {busy ? 'Waiting for your device…' : 'Add a passkey'}
        </button>
      )}
    </div>
  )
}
