'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PublicRecord, RefKind } from './types'
import { classifyFailure, fetchJson, type FailureKind, type LoadStatus } from '@/lib/net/loadState'
import { recordFreshness, type Freshness } from './freshness'

export interface ActiveRecordState<K extends RefKind> {
  /** null = none approved (or the load failed — check `status`); undefined = still loading. */
  record: PublicRecord<K> | null | undefined
  /** loading · ready · empty (none approved) · failed · offline — audit §24.3. */
  status: LoadStatus
  failure: FailureKind | null
  /** Kept for older callers: true when the load failed (including offline). */
  failed: boolean
  freshness: Freshness | null
  retry: () => void
}

/**
 * The approved record of a kind in effect today. A failed load is reported
 * as failed — never as "nothing approved", which would tell the visitor
 * something untrue.
 */
export function useActiveRecord<K extends RefKind>(kind: K, match?: string): ActiveRecordState<K> {
  const [record, setRecord] = useState<PublicRecord<K> | null | undefined>(undefined)
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [failure, setFailure] = useState<FailureKind | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    const qs = new URLSearchParams({ kind, ...(match ? { match } : {}) })
    setStatus('loading')
    setRecord(undefined)
    fetchJson<{ record: PublicRecord<K> | null }>(`/api/refdata?${qs}`, { signal: ctrl.signal })
      .then((d) => {
        setRecord(d.record)
        setFailure(null)
        setStatus(d.record ? 'ready' : 'empty')
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return
        const k = classifyFailure(e, typeof navigator === 'undefined' || navigator.onLine !== false)
        setFailure(k)
        setRecord(null)
        setStatus(k === 'offline' ? 'offline' : 'failed')
      })
    return () => ctrl.abort()
  }, [kind, match, attempt])
  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  return {
    record,
    status,
    failure,
    failed: status === 'failed' || status === 'offline',
    freshness: record ? recordFreshness(kind, record.source.retrievedAt) : null,
    retry,
  }
}

/** Every approved record of a kind in effect today, with the same states. */
export function useRecords<K extends RefKind>(kind: K, date?: string): { records: PublicRecord<K>[]; status: LoadStatus; failure: FailureKind | null; retry: () => void } {
  const [records, setRecords] = useState<PublicRecord<K>[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [failure, setFailure] = useState<FailureKind | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    const qs = new URLSearchParams({ kind, all: '1', ...(date ? { date } : {}) })
    setStatus('loading')
    fetchJson<{ records: PublicRecord<K>[] }>(`/api/refdata?${qs}`, { signal: ctrl.signal })
      .then((d) => {
        setRecords(d.records ?? [])
        setFailure(null)
        setStatus(d.records?.length ? 'ready' : 'empty')
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return
        const k = classifyFailure(e, typeof navigator === 'undefined' || navigator.onLine !== false)
        setFailure(k)
        setRecords([])
        setStatus(k === 'offline' ? 'offline' : 'failed')
      })
    return () => ctrl.abort()
  }, [kind, date, attempt])
  return { records, status, failure, retry: useCallback(() => setAttempt((a) => a + 1), []) }
}
