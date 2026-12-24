'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { bulkDiscountForLines, firstOrderDiscount } from '@/lib/pricing'
import { deliveryFee, isParish, type DeliveryMethod } from '@/lib/delivery'
import { pointsToValue } from '@/lib/loyalty'

export interface CartItem {
  name: string
  price: number
  spec: string
  qty: number
}

interface CartContextValue {
  items: CartItem[]
  count: number
  subtotal: number
  delivery: number
  deliveryOptIn: boolean
  setDeliveryOptIn: (optIn: boolean) => void
  /** Parish and speed chosen for delivery — the same choice checkout starts from (audit 6.1g). */
  deliveryParish: string
  deliveryMethod: Exclude<DeliveryMethod, 'pickup'>
  setDeliveryChoice: (choice: { parish?: string; method?: Exclude<DeliveryMethod, 'pickup'> }) => void
  discount: number
  bulkDiscount: number
  bulkRate: number
  firstOrderEligible: boolean
  firstOrderDiscountAmt: number
  total: number
  promoOn: boolean
  promoCode: string | null
  pointsApplied: number
  pointsDiscount: number
  hydrated: boolean
  addItem: (item: Omit<CartItem, 'qty'>) => void
  inc: (name: string) => void
  dec: (name: string) => void
  remove: (name: string) => void
  /** Bring a line up to its current price or quantity after the cart is re-checked (audit KE-022). */
  reprice: (name: string, price: number) => void
  setQty: (name: string, qty: number) => void
  clear: () => void
  applyPromo: (code: string) => Promise<{ valid: boolean; message: string }>
  removePromo: () => void
  applyPoints: (points: number) => void
  removePoints: () => void
  setFirstOrderEligible: (eligible: boolean) => void
}

interface AppliedPromo {
  code: string
  type: 'PERCENT' | 'FIXED'
  value: number
}

const CartContext = createContext<CartContextValue | null>(null)

const STORAGE_KEY = 'ke-cart'
const PROMO_KEY = 'ke-promo'
const POINTS_KEY = 'ke-points-applied'
const CART_ID_KEY = 'ke-cart-id'
const DELIVERY_OPT_IN_KEY = 'ke-delivery-opt-in'
const DELIVERY_CHOICE_KEY = 'ke-delivery-choice-v1'

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [promo, setPromo] = useState<AppliedPromo | null>(null)
  const [pointsApplied, setPointsApplied] = useState(0)
  const [firstOrderEligible, setFirstOrderEligible] = useState(false)
  // Delivery is never charged until the customer confirms they want it —
  // unset (false) leaves it off the cart total; the real fee (by parish and
  // method) and the delivery address are still collected at checkout.
  const [deliveryOptIn, setDeliveryOptIn] = useState(false)
  const [deliveryParish, setDeliveryParish] = useState('Kingston')
  const [deliveryMethod, setDeliveryMethod] = useState<Exclude<DeliveryMethod, 'pickup'>>('standard')
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setItems(JSON.parse(raw))
      const p = localStorage.getItem(PROMO_KEY)
      if (p) setPromo(JSON.parse(p))
      const pts = localStorage.getItem(POINTS_KEY)
      if (pts) setPointsApplied(Number(pts) || 0)
      const d = localStorage.getItem(DELIVERY_OPT_IN_KEY)
      if (d) setDeliveryOptIn(d === '1')
      const ch = JSON.parse(localStorage.getItem(DELIVERY_CHOICE_KEY) ?? 'null') as { parish?: unknown; method?: unknown } | null
      if (ch && isParish(ch.parish)) setDeliveryParish(ch.parish)
      if (ch && (ch.method === 'standard' || ch.method === 'express')) setDeliveryMethod(ch.method)
    } catch {
      // ignore malformed storage
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(DELIVERY_OPT_IN_KEY, deliveryOptIn ? '1' : '0')
    localStorage.setItem(DELIVERY_CHOICE_KEY, JSON.stringify({ parish: deliveryParish, method: deliveryMethod }))
  }, [deliveryOptIn, deliveryParish, deliveryMethod, hydrated])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items, hydrated])

  // Persist a server-side cart snapshot (debounced) for abandoned-cart +
  // conversion analytics. Best-effort; failures are ignored.
  useEffect(() => {
    if (!hydrated) return
    let cartId = ''
    try {
      cartId = localStorage.getItem(CART_ID_KEY) ?? ''
      if (!cartId) {
        cartId = (crypto?.randomUUID?.() ?? `c-${Date.now()}-${Math.random().toString(36).slice(2)}`)
        localStorage.setItem(CART_ID_KEY, cartId)
      }
    } catch {
      return
    }
    const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)
    const t = setTimeout(() => {
      fetch('/api/cart/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartId, items: items.map((i) => ({ name: i.name, price: i.price, qty: i.qty })), total }),
        keepalive: true,
      }).catch(() => {})
    }, 1200)
    return () => clearTimeout(t)
  }, [items, hydrated])

  useEffect(() => {
    if (!hydrated) return
    if (promo) localStorage.setItem(PROMO_KEY, JSON.stringify(promo))
    else localStorage.removeItem(PROMO_KEY)
  }, [promo, hydrated])

  useEffect(() => {
    if (!hydrated) return
    if (pointsApplied > 0) localStorage.setItem(POINTS_KEY, String(pointsApplied))
    else localStorage.removeItem(POINTS_KEY)
  }, [pointsApplied, hydrated])

  const value = useMemo<CartContextValue>(() => {
    const addItem = (item: Omit<CartItem, 'qty'>) =>
      setItems((prev) => {
        const hit = prev.find((c) => c.name === item.name)
        if (hit) return prev.map((c) => (c.name === item.name ? { ...c, qty: c.qty + 1 } : c))
        return [...prev, { ...item, qty: 1 }]
      })

    const inc = (name: string) =>
      setItems((prev) => prev.map((c) => (c.name === name ? { ...c, qty: c.qty + 1 } : c)))

    const dec = (name: string) =>
      setItems((prev) =>
        prev
          .map((c) => (c.name === name ? { ...c, qty: c.qty - 1 } : c))
          .filter((c) => c.qty > 0)
      )

    const remove = (name: string) => setItems((prev) => prev.filter((c) => c.name !== name))

    const reprice = (name: string, price: number) => setItems((prev) => prev.map((c) => (c.name === name ? { ...c, price } : c)))

    const setQty = (name: string, qty: number) =>
      setItems((prev) => prev.map((c) => (c.name === name ? { ...c, qty: Math.max(0, Math.floor(qty)) } : c)).filter((c) => c.qty > 0))

    const clear = () => {
      setItems([])
      setPromo(null)
      setPointsApplied(0)
    }

    const subtotalNow = items.reduce((a, c) => a + c.price * c.qty, 0)

    const applyPromo = async (code: string): Promise<{ valid: boolean; message: string }> => {
      try {
        const res = await fetch('/api/promo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: subtotalNow }),
        })
        const data = await res.json()
        if (data.valid) setPromo({ code: data.code, type: data.type, value: data.value })
        return { valid: Boolean(data.valid), message: data.message }
      } catch {
        return { valid: false, message: 'Could not check that code right now.' }
      }
    }

    const removePromo = () => setPromo(null)

    const applyPoints = (points: number) => setPointsApplied(Math.max(0, Math.floor(points)))
    const removePoints = () => setPointsApplied(0)

    const count = items.reduce((a, c) => a + c.qty, 0)
    const subtotal = subtotalNow
    // Only counted once the customer has confirmed they want delivery; then
    // it's the same rate-sheet fee checkout and the server charge (audit 6.1g).
    const delivery = !deliveryOptIn || subtotal === 0 ? 0 : deliveryFee(deliveryMethod, deliveryParish, subtotal)
    const setDeliveryChoice = (c: { parish?: string; method?: Exclude<DeliveryMethod, 'pickup'> }) => {
      if (c.parish && isParish(c.parish)) setDeliveryParish(c.parish)
      if (c.method) setDeliveryMethod(c.method)
    }
    const bulkDiscount = bulkDiscountForLines(items)
    const bulkRate = subtotal > 0 ? bulkDiscount / subtotal : 0
    const firstOrderDiscountAmt = firstOrderDiscount(items, firstOrderEligible)
    // Recompute the promo discount against the current subtotal so it stays
    // correct as the cart changes.
    const discount = promo
      ? promo.type === 'PERCENT'
        ? Math.min(Math.round(subtotal * (promo.value / 100)), subtotal)
        : Math.min(Math.round(promo.value), subtotal)
      : 0
    const pointsDiscount = pointsToValue(pointsApplied)
    const total = Math.max(0, subtotal + delivery - discount - bulkDiscount - firstOrderDiscountAmt - pointsDiscount)

    return {
      items, count, subtotal, delivery, deliveryOptIn, setDeliveryOptIn, deliveryParish, deliveryMethod, setDeliveryChoice, discount, bulkDiscount, bulkRate, firstOrderEligible, firstOrderDiscountAmt, total,
      promoOn: Boolean(promo), promoCode: promo?.code ?? null,
      pointsApplied, pointsDiscount,
      hydrated, addItem, inc, dec, remove, reprice, setQty, clear, applyPromo, removePromo, applyPoints, removePoints, setFirstOrderEligible,
    }
  }, [items, promo, pointsApplied, firstOrderEligible, deliveryOptIn, deliveryParish, deliveryMethod, hydrated])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
