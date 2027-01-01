'use client'

export const dynamic = 'force-dynamic'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Truck } from 'lucide-react'
import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, type FailureKind } from '@/lib/net/loadState'
import CommerceShell from '@/components/shop/CommerceShell'
import { Button, FeatureIcon, inputStyle } from '@/components/shop/ui'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Track your order' }])

interface StageDto {
  key: string
  label: string
  headline: string
  blurb: string
  done: boolean
  current: boolean
  at: string | null
}
interface TrackDto {
  orderNo: string
  cancelled: boolean
  stage: number
  lastStage: number
  delayed: boolean
  delayReason: string | null
  estimatedDelivery: string | null
  placedAt: string
  items: { name: string; qty: number }[]
  stages: StageDto[]
  updates: { label: string | null; note: string | null; at: string }[]
}

function fmtTime(iso: string | null): string {
  if (!iso) return 'N/A'
  const d = new Date(iso)
  const today = new Date()
  const sameDay = d.toDateString() === today.toDateString()
  const t = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
  return sameDay ? `Today, ${t}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + `, ${t}`
}

function TrackInner() {
  const router = useRouter()
  const params = useSearchParams()
  const [data, setData] = useState<TrackDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [failure, setFailure] = useState<FailureKind | null>(null)
  /** What the visitor typed in the form; the server only answers when the email matches the order. */
  const lookup = useRef<{ no: string; email: string } | null>(null)
  const [asked, setAsked] = useState(false)

  const load = useCallback(async () => {
    let no = params.get('no')?.trim() ?? ''
    let token = params.get('t')?.trim() ?? ''
    const email = lookup.current?.email ?? ''
    if (lookup.current) no = lookup.current.no
    if (!no) {
      try {
        no = sessionStorage.getItem('ke-last-order') ?? ''
        token = sessionStorage.getItem('ke-last-order-token') ?? ''
      } catch {
        // ignore
      }
    }
    const qs = no ? `?no=${encodeURIComponent(no)}${token ? `&t=${encodeURIComponent(token)}` : ''}${email ? `&email=${encodeURIComponent(email)}` : ''}` : ''
    setAsked(!!no)
    // Only a 404 means "not found"; a dropped connection or a server error is said as that (audit §24.3).
    setLoading(true)
    setFailure(null)
    try {
      setData(await fetchJson(`/api/orders/track${qs}`))
      setNotFound(false)
    } catch (e) {
      const kind = classifyFailure(e, navigator.onLine !== false)
      if (kind === 'not_found' || kind === 'bad_request') setNotFound(true)
      else setFailure(kind)
    }
    setLoading(false)
  }, [params])

  useEffect(() => {
    load()
  }, [load])

  // Live refresh while the order is still in transit.
  useEffect(() => {
    if (!data || data.cancelled || data.stage >= data.lastStage) return
    const id = setInterval(load, 20000)
    return () => clearInterval(id)
  }, [data, load])

  if (loading) {
    return (
      <CommerceShell footerCta={false}>
        <section style={{ maxWidth: 680, margin: '0 auto', padding: '80px var(--ke-gutter)', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          Loading your order…
        </section>
      </CommerceShell>
    )
  }

  if (failure && !data) {
    return (
      <CommerceShell footerCta={false}>
        <section style={{ maxWidth: 680, margin: '0 auto', padding: '80px var(--ke-gutter)' }}>
          <LoadNotice status={failure === 'offline' ? 'offline' : 'failed'} failure={failure} what="your order" onRetry={() => load()} semantic testId="track-state" />
        </section>
      </CommerceShell>
    )
  }

  if (notFound || !data) {
    return (
      <CommerceShell footerCta={false}>
        <section style={{ maxWidth: 520, margin: '0 auto', padding: '72px 24px 96px' }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,44px)', letterSpacing: '-.025em', lineHeight: 1.05, margin: 0 }}>Track an order</h1>
          <p style={{ fontSize: 15.5, lineHeight: 1.6, color: 'var(--color-text-muted)', margin: '12px 0 24px' }}>Use the number and email from your order confirmation.</p>
          {asked && (
            <p role="alert" style={{ background: 'var(--color-warning-soft)', border: '1px solid var(--color-warning)', borderRadius: 14, padding: '12px 16px', fontSize: 14.5, lineHeight: 1.5, margin: '0 0 18px' }}>
              No order matches that number and email. Check both against your confirmation, or call us on <a href="tel:+18763389958" style={{ textDecoration: 'underline' }}>876-338-9958</a>.
            </p>
          )}
          <form
            data-testid="track-form"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const raw = String(f.get('no')).trim().toUpperCase()
              lookup.current = { no: /^\d+$/.test(raw) ? `KE-${raw}` : raw, email: String(f.get('email')).trim() }
              load()
            }}
            style={{ display: 'grid', gap: 14 }}
          >
            <label style={{ fontWeight: 600, fontSize: 14 }}>
              Order number
              <input name="no" required defaultValue={lookup.current?.no ?? params.get('no') ?? ''} placeholder="KE-1234" autoCapitalize="characters" style={{ ...inputStyle, marginTop: 6 }} />
            </label>
            <label style={{ fontWeight: 600, fontSize: 14 }}>
              Email on the order
              <input name="email" type="email" required autoComplete="email" defaultValue={lookup.current?.email ?? ''} style={{ ...inputStyle, marginTop: 6 }} />
            </label>
            <Button type="submit" size="lg">Find my order</Button>
          </form>
          <p style={{ fontSize: 14.5, margin: '20px 0 0' }}>
            Have an account? <Link href="/hub/orders" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>See all your orders</Link>
          </p>
        </section>
      </CommerceShell>
    )
  }

  const current = data.stages[data.stage]
  const delivered = data.stage >= data.lastStage
  const live = !delivered && !data.cancelled

  return (
    <CommerceShell footerCta={false}>
      <section style={{ maxWidth: 680, margin: '0 auto', padding: '56px var(--ke-gutter) 96px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--color-primary-strong)' }}>ORDER&nbsp;{data.orderNo}</div>
          {live && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--color-primary-soft)', borderRadius: 999, padding: '6px 14px', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '.2em', color: 'var(--color-primary-strong)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--ke-green-500)', animation: 'kePulse 1.6s var(--ease-standard) infinite' }} />
              LIVE:&nbsp;UPDATES&nbsp;AUTOMATICALLY
            </div>
          )}
        </div>

        {data.cancelled ? (
          <>
            <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,48px)', letterSpacing: '-.025em', lineHeight: 1, margin: '14px 0 0' }}>Order cancelled</h1>
            <p style={{ fontSize: 15, color: 'var(--color-text-muted)', margin: '12px 0 0' }}>This order was cancelled. Any payment made will be refunded.</p>
          </>
        ) : (
          <>
            <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(38px,6vw,52px)', letterSpacing: '-.025em', lineHeight: 1, margin: '14px 0 0' }}>
              {current.headline}
            </h1>
            <p style={{ fontSize: 15, color: 'var(--color-text-muted)', margin: '12px 0 0' }}>{current.blurb}</p>
            {data.estimatedDelivery && !delivered && (
              <p style={{ fontSize: 13, color: 'var(--color-primary-strong)', margin: '8px 0 0', fontWeight: 600 }}>
                Estimated delivery: {fmtTime(data.estimatedDelivery)}
              </p>
            )}
            {data.delayed && (
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                  background: 'var(--ke-sun-50)',
                  border: '1px solid rgba(247,148,30,.3)',
                  borderRadius: 12,
                  padding: '12px 14px',
                  marginTop: 16,
                  maxWidth: 480,
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 700,
                    fontSize: 11.5,
                    color: 'var(--ke-sun-700, #8a5a00)',
                    textTransform: 'uppercase',
                    letterSpacing: '.04em',
                    flexShrink: 0,
                  }}
                >
                  Delayed
                </span>
                <span style={{ fontSize: 13, color: 'var(--ke-sun-700, #8a5a00)', lineHeight: 1.5 }}>
                  {data.delayReason || 'This order has been delayed — we\'ll update you as soon as it moves.'}
                </span>
              </div>
            )}
          </>
        )}

        {!data.cancelled && (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 22, padding: 30, marginTop: 28, boxShadow: 'var(--shadow-md)' }}>
            {data.stages.map((s, i) => {
              const hasLine = i < data.stages.length - 1
              return (
                <div key={s.key} style={{ display: 'flex', gap: 18 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        flexShrink: 0,
                        background: s.done ? 'var(--ke-green-500)' : 'var(--color-surface)',
                        border: s.done ? 'none' : '2px solid var(--color-border-strong)',
                        color: '#fff',
                        fontSize: 11,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        animation: s.current && live ? 'kePulse 1.6s var(--ease-standard) infinite' : undefined,
                      }}
                    >
                      {s.done && '✓'}
                    </div>
                    {hasLine && <div style={{ width: 2, flex: 1, minHeight: 26, background: i < data.stage ? 'var(--ke-green-500)' : 'var(--color-border)' }} />}
                  </div>
                  <div style={{ paddingBottom: 18, flex: 1, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: s.done ? 700 : 600, fontSize: 15, color: s.done ? 'var(--color-text)' : 'var(--color-text-muted)' }}>{s.label}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.05em', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{s.done ? fmtTime(s.at) : ''}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {data.updates.length > 0 && (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: 22, marginTop: 16 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Updates from the team</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {data.updates.map((u, i) => (
                <div key={i} style={{ display: 'flex', gap: 12, fontSize: 13.5 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--color-text-muted)', whiteSpace: 'nowrap', paddingTop: 2 }}>{fmtTime(u.at)}</span>
                  <span style={{ color: 'var(--color-text)' }}>{u.note}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 18, padding: '18px 22px', marginTop: 16 }}>
          <FeatureIcon tone="teal">
            <Truck size={20} />
          </FeatureIcon>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15 }}>Kingston courier</div>
            <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 2 }}>Hand-delivered by the team. Call us anytime.</div>
          </div>
          <a href="tel:+18763389958"><Button size="sm" variant="outline">Call</Button></a>
        </div>

        {delivered && !data.cancelled && (
          <p style={{ fontSize: 14.5, margin: '20px 0 0', color: 'var(--color-text-muted)' }}>
            How is it working out? Signed-in customers can review what they bought, on its page in the <Link href="/shop" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>shop</Link>.
          </p>
        )}

        <div style={{ marginTop: 24 }}>
          <button type="button" onClick={() => router.push('/hub/orders')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.2em', color: 'var(--color-primary-strong)' }}>
            ←&nbsp;ALL&nbsp;MY&nbsp;ORDERS
          </button>
        </div>
      </section>
    </CommerceShell>
  )
}

export default function TrackPage() {
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <Suspense fallback={null}>
        <TrackInner />
      </Suspense>
    </>
  )
}
