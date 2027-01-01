'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { BellRing } from 'lucide-react'
import { fetchJson, errorText } from '@/lib/net/loadState'
import SquashSwitch from '@/components/motion/SquashSwitch'

/**
 * Opt-in hurricane-season reminder (audit §26.1): one email a year in late May.
 * Off unless the customer turns it on; the same switch is in Hub → Settings.
 */
export default function StormReminder() {
  const { status } = useSession()
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (status !== 'authenticated') return
    fetchJson<{ prefs: Record<string, boolean> }>('/api/hub/notification-prefs')
      .then((j) => setOn(Boolean(j.prefs.storm_season)))
      .catch(() => setOn(null))
  }, [status])

  async function set(next: boolean) {
    setBusy(true)
    setMsg(null)
    try {
      const j = await fetchJson<{ prefs: Record<string, boolean> }>('/api/hub/notification-prefs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'storm_season', on: next }),
      })
      setOn(Boolean(j.prefs.storm_season))
      setMsg(next ? 'Done — we’ll email you once in late May, before the season starts.' : 'Reminder turned off.')
    } catch (e) {
      setMsg(errorText(e, 'your settings'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ke-sr-reminder" aria-labelledby="sr-remind-title" data-testid="storm-reminder">
      <BellRing size={20} aria-hidden style={{ color: 'var(--ke-accent-text)', flex: 'none' }} />
      <div style={{ display: 'grid', gap: 6 }}>
        <h2 id="sr-remind-title">Get a reminder before hurricane season</h2>
        <p>One email a year, in the last days of May, to charge your gear and re-check your plan before the season starts on 1 June. Nothing else, and you can turn it off any time.</p>
        {status === 'authenticated' ? (
          on == null ? (
            <p role="status">Checking your settings…</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <SquashSwitch checked={on} onChange={set} disabled={busy} labelledBy="sr-remind-label" size={30} testId="storm-reminder-toggle" />
              <span id="sr-remind-label" style={{ color: 'var(--ke-ink-strong)', fontWeight: 600, fontSize: 15 }}>Remind me in late May</span>
            </div>
          )
        ) : status === 'unauthenticated' ? (
          <p>
            <Link href="/login?callbackUrl=/storm-ready" className="ke-sr-link">
              Sign in or create an account
            </Link>{' '}
            to turn it on — we need an email address to send it to.
          </p>
        ) : null}
        {msg && (
          <p role="status" data-testid="storm-reminder-msg">
            {msg}
          </p>
        )}
      </div>
    </section>
  )
}
