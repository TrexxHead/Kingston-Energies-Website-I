'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShoppingBag, Zap, X, ArrowRight, Gem, Truck, Store } from 'lucide-react'
import CommerceShell from '@/components/shop/CommerceShell'
import { Button, FeatureIcon, inputStyle } from '@/components/shop/ui'
import { useCart } from '@/components/cart/CartContext'
import { useToast } from '@/components/cart/ToastContext'
import { analytics } from '@/lib/analytics'
import { CATALOG, fmt } from '@/lib/catalog'
import { FREE_DELIVERY_THRESHOLD } from '@/lib/pricing'
import { PARISHES, deliveryFee, deliveryTimeframe } from '@/lib/delivery'
import { useCartReview } from '@/components/cart/useCartReview'
import { lineMessage } from '@/lib/cartReview'
import { LoadNotice } from '@/components/net/LoadNotice'

interface PointsBalance {
  signedIn: boolean
  points: number
  redeemable: number
  minRedeem: number
  step: number
  stepValue: number
  isFirstTimeCustomer: boolean
}

const RECO_IDS = ['chcab', 'ch20']

export default function CartPage() {
  const router = useRouter()
  const {
    items, subtotal, delivery, deliveryOptIn, setDeliveryOptIn, deliveryParish, deliveryMethod, setDeliveryChoice, discount, bulkDiscount, bulkRate, firstOrderDiscountAmt, total,
    promoOn, promoCode, pointsApplied, pointsDiscount,
    inc, dec, remove, reprice, setQty, hydrated, addItem, applyPromo, applyPoints, removePoints, setFirstOrderEligible,
  } = useCart()
  // Re-check prices and stock before checkout (audit KE-022).
  const review = useCartReview(items, hydrated)
  const changed = review.status === 'ready' ? review.lines.filter((l) => l.issues.length) : []
  const fixCart = () => {
    for (const l of changed) {
      if (l.issues.includes('unknown') || l.issues.includes('sold_out')) remove(l.name)
      else {
        if (l.issues.includes('short') && l.available != null) setQty(l.name, l.available)
        if (l.issues.includes('price_changed') && l.price != null) reprice(l.name, l.price)
      }
    }
    pushToast('check', 'Cart updated', 'Your cart now shows today’s prices and stock.')
  }
  const { pushToast } = useToast()
  const [promoVal, setPromoVal] = useState('')
  const [balance, setBalance] = useState<PointsBalance | null>(null)

  const empty = items.length === 0
  const countLabel = `${items.reduce((a, c) => a + c.qty, 0)} ITEMS`
  const [livePrices, setLivePrices] = useState<Record<string, number>>({})
  const recos = CATALOG.filter((p) => RECO_IDS.includes(p.id) && !items.some((i) => i.name === p.name)).map((p) => ({
    ...p,
    price: livePrices[p.id] ?? p.price,
  }))

  useEffect(() => {
    fetch('/api/rewards/balance')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setBalance(d)
        setFirstOrderEligible(Boolean(d?.isFirstTimeCustomer))
      })
      .catch(() => setBalance(null))
    fetch('/api/products')
      .then((r) => (r.ok ? r.json() : { prices: {} }))
      .then((d: { prices: Record<string, { price: number }> }) => {
        const map: Record<string, number> = {}
        for (const [id, v] of Object.entries(d.prices ?? {})) map[id] = v.price
        setLivePrices(map)
      })
      .catch(() => {})
  }, [])

  const handleApply = async () => {
    const res = await applyPromo(promoVal)
    if (res.valid) {
      setPromoVal('')
      pushToast('tag', 'Promo applied', res.message)
    } else {
      pushToast('x', 'Invalid code', res.message)
    }
  }

  const handleRedeemPoints = () => {
    if (!balance) return
    // Redeem the largest whole step available, capped by what the order can absorb.
    const maxByBalance = Math.floor(balance.points / balance.step) * balance.step
    applyPoints(maxByBalance)
    pushToast('tag', 'Points applied', `${maxByBalance} pts: ${fmt((maxByBalance / balance.step) * balance.stepValue)} off`)
  }

  return (
    <CommerceShell>
      <section style={{ maxWidth: 1140, margin: '0 auto', padding: '56px 32px 96px' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--color-primary)' }}>
          YOUR&nbsp;CART:&nbsp;{countLabel}
        </div>
        <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(38px,6vw,52px)', letterSpacing: '-.025em', lineHeight: 1, color: 'var(--color-text)', margin: '16px 0 0' }}>
          Almost yours.
        </h1>

        {empty ? (
          <div style={{ textAlign: 'center', padding: '80px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <FeatureIcon tone="green" size={64}>
              <ShoppingBag size={26} />
            </FeatureIcon>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, color: 'var(--color-text)' }}>Your cart is empty</div>
            <p style={{ fontSize: 15, color: 'var(--color-text-muted)', margin: 0 }}>Power banks, chargers and more are one tap away.</p>
            <Button onClick={() => router.push('/shop')} iconRight={<ArrowRight size={17} />}>Browse the shop</Button>
          </div>
        ) : (
          <div className="kp-2col" style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 24, marginTop: 36, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {changed.length > 0 && (
                <div role="status" data-testid="cart-changed" style={{ background: 'var(--color-warning-soft)', border: '1px solid var(--color-warning)', borderRadius: 16, padding: '14px 18px', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', color: 'var(--color-text)' }}>
                  <span style={{ flex: '1 1 240px', fontSize: 14.5, lineHeight: 1.5 }}>
                    <strong>Some things in your cart have changed since you added them.</strong> Each one is explained below.
                  </span>
                  <Button size="sm" onClick={fixCart}>Update my cart</Button>
                </div>
              )}
              {(review.status === 'failed' || review.status === 'offline') && (
                <LoadNotice status={review.status} failure={review.failure} what="today’s prices and stock" then="Checkout will confirm them before you pay." onRetry={review.retry} semantic compact testId="cart-review-state" />
              )}
              {items.map((ci) => (
                <div key={ci.name} style={{ display: 'flex', alignItems: 'center', gap: 16, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: '16px 20px' }}>
                  <FeatureIcon tone="green" size={40}>
                    <Zap size={18} />
                  </FeatureIcon>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, color: 'var(--color-text)' }}>{ci.name}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.14em', color: 'var(--color-text-muted)', marginTop: 3 }}>{ci.spec}</div>
                    {(() => {
                      const l = review.status === 'ready' ? review.byName.get(ci.name) : undefined
                      const msg = l ? lineMessage(l, fmt) : null
                      return msg ? <div data-testid="cart-line-issue" style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--color-warning-strong)', marginTop: 6, fontWeight: 600 }}>{msg}</div> : null
                    })()}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 2, border: '1px solid var(--color-border)', borderRadius: 999, padding: 2 }}>
                    <StepBtn label="Decrease" onClick={() => dec(ci.name)}>−</StepBtn>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, minWidth: 20, textAlign: 'center' }}>{ci.qty}</span>
                    <StepBtn label="Increase" onClick={() => inc(ci.name)}>+</StepBtn>
                  </div>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 17, minWidth: 56, textAlign: 'right' }}>{fmt(ci.price * ci.qty)}</span>
                  <button type="button" aria-label="Remove" onClick={() => remove(ci.name)} style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <X size={15} />
                  </button>
                </div>
              ))}

              {recos.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.24em', color: 'var(--color-text-muted)' }}>PAIRS&nbsp;WELL&nbsp;WITH</div>
                  <div className="kp-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
                    {recos.map((rc) => (
                      <div key={rc.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--color-surface)', border: '1px dashed var(--ke-green-500)', borderRadius: 16, padding: '14px 16px' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, color: 'var(--color-text)' }}>{rc.name}</div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '.16em', color: 'var(--color-primary-strong)', marginTop: 3 }}>COMPLETES YOUR KIT</div>
                        </div>
                        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15 }}>{fmt(rc.price)}</span>
                        <Button size="sm" variant="outline" onClick={() => { addItem({ name: rc.name, price: rc.price, spec: rc.spec }); analytics.trackAddToCart(rc.id, rc.name, 1, rc.price); pushToast('check', 'Added to cart', rc.name) }}>Add</Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 20, padding: 26, boxShadow: 'var(--shadow-md)', position: 'sticky', top: 88 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18, color: 'var(--color-text)' }}>Summary</div>

              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: 8 }}>Getting this to you</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setDeliveryOptIn(false)}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '12px 8px', borderRadius: 12,
                      border: !deliveryOptIn ? '1.5px solid var(--ke-green-500)' : '1.5px solid var(--color-border)',
                      background: !deliveryOptIn ? 'var(--color-primary-soft)' : 'var(--color-surface)', cursor: 'pointer',
                    }}
                  >
                    <Store size={17} color={!deliveryOptIn ? 'var(--color-primary-strong)' : 'var(--color-text-muted)'} />
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 12.5, color: !deliveryOptIn ? 'var(--color-primary-strong)' : 'var(--color-text-muted)' }}>
                      I&apos;ll pick it up
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryOptIn(true)}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '12px 8px', borderRadius: 12,
                      border: deliveryOptIn ? '1.5px solid var(--ke-green-500)' : '1.5px solid var(--color-border)',
                      background: deliveryOptIn ? 'var(--color-primary-soft)' : 'var(--color-surface)', cursor: 'pointer',
                    }}
                  >
                    <Truck size={17} color={deliveryOptIn ? 'var(--color-primary-strong)' : 'var(--color-text-muted)'} />
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 12.5, color: deliveryOptIn ? 'var(--color-primary-strong)' : 'var(--color-text-muted)' }}>
                      Deliver to me
                    </span>
                  </button>
                </div>
                {deliveryOptIn && (
                  <div data-testid="cart-delivery-choice" style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Parish
                      <select data-testid="cart-parish" value={deliveryParish} onChange={(e) => setDeliveryChoice({ parish: e.target.value })} style={{ ...inputStyle, marginTop: 4, appearance: 'none' }}>
                        {PARISHES.map((p) => <option key={p}>{p}</option>)}
                      </select>
                    </label>
                    <div role="radiogroup" aria-label="Delivery speed" style={{ display: 'grid', gap: 6 }}>
                      {(['standard', 'express'] as const).map((m) => {
                        const fee = deliveryFee(m, deliveryParish, subtotal)
                        return (
                          <label key={m} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--color-text)', cursor: 'pointer' }}>
                            <input type="radio" name="cart-delm" data-testid={`cart-method-${m}`} checked={deliveryMethod === m} onChange={() => setDeliveryChoice({ method: m })} />
                            {m === 'standard' ? 'Standard' : 'Express'}: {deliveryTimeframe(m, deliveryParish)} ({fee === 0 ? 'Free' : fmt(fee)})
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
                <p style={{ fontSize: 11.5, color: 'var(--color-text-subtle)', margin: '8px 0 0', lineHeight: 1.5 }}>
                  {deliveryOptIn
                    ? 'Same rates as checkout — you can still change parish or speed there, and add the address.'
                    : 'Pick a location at checkout, or switch to delivery to see the fee for your parish.'}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 18, fontSize: 14.5 }}>
                <Row label="Subtotal" value={fmt(subtotal)} />
                {deliveryOptIn && <Row label={`Delivery: ${deliveryMethod === 'express' ? 'express' : 'standard'} to ${deliveryParish}`} value={delivery === 0 ? 'Free' : fmt(delivery)} valueColor="var(--color-primary-strong)" />}
                {deliveryOptIn && subtotal > 0 && subtotal < FREE_DELIVERY_THRESHOLD && (
                  <p data-testid="cart-free-delivery" style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: 0 }}>
                    Add {fmt(FREE_DELIVERY_THRESHOLD - subtotal)} more for free standard delivery anywhere in Jamaica.
                  </p>
                )}
                {bulkDiscount > 0 && <Row label={`Bulk discount (3+ of the same item): ${Math.round(bulkRate * 100)}% off`} value={'−' + fmt(bulkDiscount)} labelColor="var(--color-primary-strong)" valueColor="var(--color-primary-strong)" />}
                {firstOrderDiscountAmt > 0 && <Row label="First order: 10% off your first item" value={'−' + fmt(firstOrderDiscountAmt)} labelColor="var(--color-primary-strong)" valueColor="var(--color-primary-strong)" />}
                {promoOn && <Row label={`Promo: ${promoCode}`} value={'−' + fmt(discount)} labelColor="var(--color-primary-strong)" valueColor="var(--color-primary-strong)" />}
                {pointsApplied > 0 && <Row label={`Points: ${pointsApplied} pts`} value={'−' + fmt(pointsDiscount)} labelColor="var(--color-primary-strong)" valueColor="var(--color-primary-strong)" />}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 12, marginTop: 4 }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Total</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20 }}>{fmt(total)}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <input value={promoVal} onChange={(e) => setPromoVal(e.target.value.toUpperCase())} placeholder="Promo code" style={{ ...inputStyle, flex: 1, minWidth: 0, height: 40, textTransform: 'uppercase' }} />
                <Button size="sm" variant="ghost" onClick={handleApply}>Apply</Button>
              </div>

              {/* Rewards points redemption — same slot as the promo code. */}
              {balance?.signedIn && (
                <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 14, background: 'var(--color-primary-soft)', border: '1px solid var(--ke-green-100, #e3f3cb)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: pointsApplied > 0 ? 0 : 8 }}>
                    <Gem size={15} color="var(--color-primary-strong)" />
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--color-text)' }}>Rewards points</span>
                  </div>

                  {pointsApplied > 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                      <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>{pointsApplied} pts applied: {fmt(pointsDiscount)} off</span>
                      <Button size="sm" variant="ghost" onClick={removePoints}>Remove</Button>
                    </div>
                  ) : balance.points >= balance.minRedeem ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                        You have <strong style={{ color: 'var(--color-text)' }}>{balance.points} pts</strong>: redeem {Math.floor(balance.points / balance.step) * balance.step} pts for {fmt(balance.redeemable)} off
                      </span>
                      <Button size="sm" variant="outline" onClick={handleRedeemPoints}>Use points</Button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 6 }}>
                        <span>{balance.points} / {balance.minRedeem} pts</span>
                        <span>{balance.minRedeem - balance.points} more to unlock {fmt(balance.stepValue)} off</span>
                      </div>
                      <div style={{ height: 7, borderRadius: 999, background: 'rgba(0,0,0,.08)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, (balance.points / balance.minRedeem) * 100)}%`, height: '100%', background: 'var(--ke-green-500)', borderRadius: 999 }} />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ marginTop: 16 }}>
                {changed.length > 0 ? (
                  <Button size="lg" block onClick={fixCart}>Update my cart to check out</Button>
                ) : (
                  <Button size="lg" block onClick={() => router.push('/checkout')} iconRight={<ArrowRight size={17} />}>Checkout</Button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </CommerceShell>
  )
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--color-text)' }}>
      {children}
    </button>
  )
}

function Row({ label, value, labelColor, valueColor }: { label: string; value: string; labelColor?: string; valueColor?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span style={{ color: labelColor ?? 'var(--color-text-muted)' }}>{label}</span>
      <span style={{ fontWeight: 600, color: valueColor }}>{value}</span>
    </div>
  )
}
