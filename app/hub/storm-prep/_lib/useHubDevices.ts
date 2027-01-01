'use client'

import { useCallback, useEffect, useState } from 'react'
import { classifyFailure, fetchJson, type FailureKind } from '@/lib/net/loadState'
import type { DeviceSignal } from './reserve'

/**
 * The account's registered devices for the storm-prep tools, with a real
 * failure state (audit §24.3): a list that didn't load is never shown as
 * "no backup power", and never scores the household lower.
 */
export function useHubDevices(): { devices: DeviceSignal[]; devicesLoaded: boolean; failure: FailureKind | null; retry: () => void } {
  const [devices, setDevices] = useState<DeviceSignal[]>([])
  const [devicesLoaded, setDevicesLoaded] = useState(false)
  const [failure, setFailure] = useState<FailureKind | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    setDevicesLoaded(false)
    fetchJson<{ devices: DeviceSignal[] }>('/api/hub/devices')
      .then((d) => {
        if (cancelled) return
        setDevices(d.devices ?? [])
        setFailure(null)
      })
      .catch((e) => !cancelled && setFailure(classifyFailure(e, navigator.onLine !== false)))
      .finally(() => !cancelled && setDevicesLoaded(true))
    return () => {
      cancelled = true
    }
  }, [attempt])
  return { devices, devicesLoaded, failure, retry: useCallback(() => setAttempt((a) => a + 1), []) }
}
