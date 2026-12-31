'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { preferBills } from './appList'
import type { BillFigures, SavedBill } from './savedBill'

/**
 * The visitor's bills wherever they chose to keep them: on this device
 * (localStorage, shared with the older tools) and, when signed in, on their
 * account. The account copy wins when both have the same period.
 */

const KEY = 'ke-bill-history-v1'
export const DEVICE_LIMIT = 60

type DeviceBill = BillFigures & { days: number }
export type KnownBill = BillFigures & { days: number; where: 'device' | 'account'; id?: string; hasFile?: boolean }

export const periodKey = (b: Pick<BillFigures, 'periodStart' | 'periodEnd'>) => `${b.periodStart}|${b.periodEnd}`
export const billDays = (b: Pick<BillFigures, 'periodStart' | 'periodEnd'>) => Math.max(1, Math.round((Date.parse(b.periodEnd) - Date.parse(b.periodStart)) / 86_400_000))

export function readDeviceBills(): DeviceBill[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((b) => b && b.periodStart && b.periodEnd && Number.isFinite(b.kwh) && Number.isFinite(b.currentCharges)) : []
  } catch {
    return []
  }
}
export function writeDeviceBills(bills: DeviceBill[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify([...bills].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-DEVICE_LIMIT)))
    return true
  } catch {
    return false
  }
}

export function useBills() {
  const { status } = useSession()
  const signedIn = status === 'authenticated'
  const [device, setDevice] = useState<DeviceBill[]>([])
  const [account, setAccount] = useState<SavedBill[]>([])
  const [canKeepFiles, setCanKeepFiles] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const take = useCallback(async (res: Response) => {
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j.error ?? 'Saved bills aren’t available right now.')
    setAccount(j.bills)
    setCanKeepFiles(!!j.canKeepFiles)
    setError(null)
    return j.bills as SavedBill[]
  }, [])

  useEffect(() => {
    setDevice(readDeviceBills())
    if (status === 'loading') return
    if (!signedIn) {
      setAccount([])
      setReady(true)
      return
    }
    let live = true
    fetch('/api/bills')
      .then((r) => (live ? take(r) : null))
      .catch((e) => live && setError(e instanceof Error ? e.message : null))
      .finally(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [status, signedIn, take])

  const bills = useMemo<KnownBill[]>(() => {
    const m = new Map<string, KnownBill>()
    for (const b of device) m.set(periodKey(b), { ...b, days: billDays(b), where: 'device' })
    for (const b of account) m.set(periodKey(b), { ...b, days: billDays(b), where: 'account' })
    return [...m.values()].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))
  }, [device, account])

  const keepOnDevice = useCallback((add: BillFigures[]) => {
    const m = new Map(readDeviceBills().map((b) => [periodKey(b), b]))
    for (const b of add) m.set(periodKey(b), { ...b, days: billDays(b) })
    const next = [...m.values()]
    const kept = writeDeviceBills(next)
    if (kept) setDevice(next)
    return kept
  }, [])
  const keepOnAccount = useCallback(async (add: BillFigures[]) => take(await fetch('/api/bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bills: add }) })), [take])

  const remove = useCallback(async (b: KnownBill) => {
    if (b.id) {
      const res = await fetch(`/api/bills/${b.id}`, { method: 'DELETE' })
      if (!res.ok && res.status !== 404) throw new Error('That bill couldn’t be removed. Try again.')
      setAccount((a) => a.filter((x) => x.id !== b.id))
    }
    const next = readDeviceBills().filter((x) => periodKey(x) !== periodKey(b))
    writeDeviceBills(next)
    setDevice(next)
  }, [])
  const removeAll = useCallback(async () => {
    if (signedIn) {
      const res = await fetch('/api/bills', { method: 'DELETE' })
      if (!res.ok) throw new Error('Your bills couldn’t be removed. Try again.')
      setAccount([])
    }
    writeDeviceBills([])
    setDevice([])
  }, [signedIn])

  return { bills, ready, signedIn, canKeepFiles, error, keepOnDevice, keepOnAccount, remove, removeAll }
}

/** Average monthly kWh (30.4 days) over the latest year of bills, and how many bills it used. */
export function usualMonthlyKwh(bills: Pick<BillFigures, 'periodStart' | 'periodEnd' | 'kwh' | 'source'>[]): { kwh: number; bills: number } | null {
  const use = preferBills(bills).filter((b) => b.kwh > 0).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-12)
  const days = use.reduce((a, b) => a + billDays(b), 0)
  return use.length ? { kwh: Math.round((use.reduce((a, b) => a + b.kwh, 0) / days) * (365.25 / 12)), bills: use.length } : null
}
