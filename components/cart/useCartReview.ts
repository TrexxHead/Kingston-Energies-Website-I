'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchJson, classifyFailure, type FailureKind, type LoadStatus } from '@/lib/net/loadState'
import type { LineReview } from '@/lib/cartReview'
import type { CartItem } from './CartContext'

/**
 * Re-checks the cart's prices and stock with the server whenever the cart
 * changes (audit KE-022). A failed check never blocks checkout — the order
 * endpoints check everything again — it only means changes show there.
 */
export function useCartReview(items: CartItem[], enabled: boolean) {
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [lines, setLines] = useState<LineReview[]>([])
  const [failure, setFailure] = useState<FailureKind | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify(items.map((i) => [i.name, i.price, i.qty]))
  const ctrl = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!enabled) return
    if (!items.length) {
      setLines([])
      setStatus('empty')
      return
    }
    const t = setTimeout(() => {
      ctrl.current?.abort()
      const c = new AbortController()
      ctrl.current = c
      setStatus('loading')
      fetchJson<{ lines: LineReview[] }>('/api/cart/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.map((i) => ({ name: i.name, price: i.price, qty: i.qty })) }),
        signal: c.signal,
        timeoutMs: 12_000,
      })
        .then((d) => {
          if (c.signal.aborted) return
          setLines(d.lines)
          setFailure(null)
          setStatus('ready')
        })
        .catch((e) => {
          if (c.signal.aborted) return
          const kind = classifyFailure(e, navigator.onLine !== false)
          setFailure(kind)
          setStatus(kind === 'offline' ? 'offline' : 'failed')
        })
    }, 350)
    return () => clearTimeout(t)
  }, [key, enabled, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => ctrl.current?.abort(), [])
  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  const byName = new Map(lines.map((l) => [l.name, l]))
  return { status, lines, byName, failure, retry }
}
