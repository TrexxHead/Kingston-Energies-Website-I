'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { CloudOff, Clock, Loader2, RefreshCw, TriangleAlert, Inbox } from 'lucide-react'
import { canRetry, failureText, type FailureKind, type LoadStatus } from '@/lib/net/loadState'
import type { Freshness } from '@/lib/refdata/freshness'
import { readableDate } from '@/lib/energy/workings'

/**
 * The visible half of audit §24.3: one look for loading, empty, failed,
 * offline, stale and partial states across every integration. Styles live
 * in app/_design-system/load-states.css (root layout).
 */

/** True while the browser reports a connection. Starts true so server and first paint agree. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true)
  useEffect(() => {
    const set = () => setOnline(navigator.onLine !== false)
    set()
    window.addEventListener('online', set)
    window.addEventListener('offline', set)
    return () => {
      window.removeEventListener('online', set)
      window.removeEventListener('offline', set)
    }
  }, [])
  return online
}

export interface LoadNoticeProps {
  status: LoadStatus
  /** What is being loaded, as it reads in a sentence: "today's JPS tariff". */
  what: string
  failure?: FailureKind | null
  /** A message from our server already written for customers. */
  message?: string | null
  /** What the failure means here, said after it: "Bill savings are left out until it loads." */
  then?: string
  onRetry?: () => void
  /** For `empty`: what to say instead of the default. */
  empty?: ReactNode
  /** Show nothing while loading (when the page already shows its own placeholder). */
  quietLoading?: boolean
  compact?: boolean
  /** Storefront and hub pages: use the semantic colour tokens. */
  semantic?: boolean
  testId?: string
}

export function LoadNotice({ status, what, failure, message, then, onRetry, empty, quietLoading, compact, semantic, testId }: LoadNoticeProps) {
  const mod = `${compact ? ' is-compact' : ''}${semantic ? ' is-semantic' : ''}`
  if (status === 'ready') return null
  if (status === 'loading') {
    if (quietLoading) return null
    return (
      <p className={`ke-load is-loading${mod}`} role="status" data-testid={testId} data-state="loading">
        <Loader2 size={15} aria-hidden className="ke-load__spin" /> Loading {what}…
      </p>
    )
  }
  if (status === 'empty') {
    return (
      <p className={`ke-load is-empty${mod}`} role="status" data-testid={testId} data-state="empty">
        <Inbox size={15} aria-hidden /> <span>{empty ?? `There’s nothing to show for ${what} yet.`}</span>
      </p>
    )
  }
  const kind: FailureKind = status === 'offline' ? 'offline' : (failure ?? 'server')
  const Icon = kind === 'offline' ? CloudOff : TriangleAlert
  return (
    <div className={`ke-load is-failed${mod}`} role="alert" data-testid={testId} data-state={status} data-failure={kind}>
      <Icon size={15} aria-hidden />
      <span>
        {failureText(kind, what, message)}
        {then ? ` ${then}` : ''}
      </span>
      {onRetry && canRetry(kind) && (
        <button type="button" className="ke-load__retry" onClick={onRetry}>
          <RefreshCw size={13} aria-hidden /> Try again
        </button>
      )}
    </div>
  )
}

/** "Last checked 2 Oct 2026 — may be out of date" for an approved record past its review window. */
export function StaleNote({ freshness, what, testId }: { freshness: Freshness | null | undefined; what: string; testId?: string }) {
  if (!freshness?.stale || !freshness.checkedOn) return null
  return (
    <p className="ke-load is-stale is-compact" role="note" data-testid={testId ?? 'stale-note'} data-state="stale">
      <Clock size={14} aria-hidden /> {what} was last checked on {readableDate(freshness.checkedOn)} ({freshness.ageDays} days ago), so it may be out of date. Use your own figure if you have a newer one.
    </p>
  )
}

export interface SourceState {
  /** "today's JPS tariff" */
  what: string
  status: LoadStatus
  failure?: FailureKind | null
  /** What is left out without it: "bill savings". */
  leavesOut: string
  retry?: () => void
}

/**
 * Partial results: the page still works with what loaded, and says exactly
 * which outside data didn't load and what that leaves blank. Renders nothing
 * when every source loaded (or is genuinely empty — pages say that themselves).
 */
export function PartialNotice({ sources, testId = 'partial-notice' }: { sources: SourceState[]; testId?: string }) {
  const bad = sources.filter((s) => s.status === 'failed' || s.status === 'offline')
  if (!bad.length) return null
  const offline = bad.some((s) => s.status === 'offline')
  const retry = bad.filter((s) => s.retry && canRetry(s.status === 'offline' ? 'offline' : (s.failure ?? 'server')))
  return (
    <div className="ke-load is-failed is-partial" role="alert" data-testid={testId} data-state="partial">
      {offline ? <CloudOff size={15} aria-hidden /> : <TriangleAlert size={15} aria-hidden />}
      <div>
        <p>
          {offline ? 'You’re offline, so some published figures couldn’t load.' : 'Some published figures couldn’t load just now.'} Everything else here works; these are left blank rather than guessed:
        </p>
        <ul>
          {bad.map((s) => (
            <li key={s.what}>
              {s.what} — {s.leavesOut}
            </li>
          ))}
        </ul>
      </div>
      {retry.length > 0 && (
        <button type="button" className="ke-load__retry" onClick={() => retry.forEach((s) => s.retry!())}>
          <RefreshCw size={13} aria-hidden /> Try again
        </button>
      )}
    </div>
  )
}

/** Site-wide: says once, politely, when the connection drops and when it comes back. */
export function OfflineBanner() {
  const online = useOnline()
  const [back, setBack] = useState(false)
  const [wasOffline, setWasOffline] = useState(false)
  useEffect(() => {
    if (!online) setWasOffline(true)
    else if (wasOffline) {
      setBack(true)
      const t = window.setTimeout(() => setBack(false), 4000)
      return () => window.clearTimeout(t)
    }
  }, [online]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ke-offline-banner" role="status" aria-live="polite" data-testid="offline-banner" data-state={!online ? 'offline' : back ? 'back' : 'online'} hidden={online && !back}>
      {!online ? (
        <>
          <CloudOff size={15} aria-hidden /> You’re offline. Things saved on this device (My Energy, your storm pack, saved estimates) still work; live data like the map, prices and weather will load when you’re back.
        </>
      ) : back ? (
        <>Back online.</>
      ) : null}
    </div>
  )
}
