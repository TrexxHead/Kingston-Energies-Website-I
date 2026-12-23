'use client'

export const dynamic = 'force-dynamic'

import Handoff, { Bone } from '@/components/motion/Handoff'
import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, serverMessage, type FailureKind } from '@/lib/net/loadState'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Topbar from '../_components/Topbar'
import { hubScreen, hubCard, hubH3 } from '../_components/ui'

interface Device {
  id: string
  name: string
  spec: string | null
  serial: string
  purchasedAt: string
  orderNo: string | null
  hasBattery: boolean
  monthsOwned: number
  returnWindowDaysLeft: number
  manufacturerWarranty: string | null
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function monthsOwnedLabel(iso: string): string {
  const months = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24 * 30.44)))
  if (months < 1) return 'less than a month'
  return `${months} month${months === 1 ? '' : 's'}`
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [serial, setSerial] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const [loadFailure, setLoadFailure] = useState<{ kind: FailureKind; msg: string | null } | null>(null)
  // A failed load is said as such — never shown as "no devices registered" (audit §24.3).
  const load = () => {
    setLoading(true)
    fetchJson<{ devices: Device[] }>('/api/hub/devices')
      .then((d) => {
        setDevices(d.devices ?? [])
        setLoadFailure(null)
      })
      .catch((e) => setLoadFailure({ kind: classifyFailure(e, navigator.onLine !== false), msg: serverMessage(e) }))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const register = async (e: React.FormEvent) => {
    e.preventDefault()
    const sn = serial.trim()
    if (!sn || submitting) return
    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/hub/devices/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serial: sn }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage({ kind: 'error', text: data.error ?? 'Could not register that device.' })
      } else {
        setMessage({ kind: 'ok', text: `✓ Device registered: ${data.pointsAwarded} loyalty points added.` })
        setSerial('')
        load()
      }
    } catch {
      setMessage({ kind: 'error', text: 'Something went wrong. Please try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Topbar title="My devices" subtitle="Registered products, warranties and upgrades" />
      <div className="ke-screen" style={hubScreen}>
        {/* Register */}
        <div style={{ ...hubCard, marginBottom: 16 }}>
          <h3 style={hubH3}>Register a new device</h3>
          <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: '0 0 14px' }}>
            The serial number is on your invoice. It&apos;s unique to the exact unit you received.
          </p>
          <form onSubmit={register} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <input
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="Enter serial number (e.g. KE-2026-00512)"
              style={{
                flex: 1,
                minWidth: 220,
                height: 48,
                padding: '0 16px',
                borderRadius: 12,
                border: '1px solid var(--color-border)',
                fontFamily: 'var(--font-mono)',
                fontSize: 13.5,
                outline: 'none',
                textTransform: 'uppercase',
              }}
            />
            <button
              type="submit"
              disabled={submitting}
              style={{
                height: 48,
                padding: '0 24px',
                borderRadius: 12,
                border: 'none',
                background: 'var(--color-primary)',
                color: 'var(--color-primary-contrast)',
                fontFamily: 'var(--font-display)',
                fontWeight: 600,
                fontSize: 14,
                cursor: submitting ? 'default' : 'pointer',
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? 'Registering…' : 'Register: +25 pts'}
            </button>
          </form>
          {message && (
            <p style={{ margin: '12px 0 0', fontSize: 13, fontWeight: 600, color: message.kind === 'ok' ? 'var(--color-primary-strong)' : 'var(--ke-sun-500, #b45309)' }}>
              {message.text}
            </p>
          )}
        </div>

        {/* Device cards */}
        <Handoff ready={!loading} label="Loading your devices" skeleton={
          <div className="ke-bones-surface hub-two-col" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
            {[0, 1].map((i) => (
              <div key={i} style={{ ...hubCard, display: 'grid', gap: 12 }}>
                <Bone hand="name" w="60%" h={22} />
                <Bone hand="meta" w="80%" h={14} />
                <Bone w="45%" h={14} />
                <Bone w="100%" h={42} r={999} />
              </div>
            ))}
          </div>
        }>
        {loadFailure && devices.length === 0 ? (
          <LoadNotice status={loadFailure.kind === 'offline' ? 'offline' : 'failed'} failure={loadFailure.kind} message={loadFailure.msg} what="your devices" onRetry={load} semantic testId="devices-state" />
        ) : devices.length === 0 ? (
          <div style={{ ...hubCard, textAlign: 'center', padding: '32px 20px' }}>
            <p style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, margin: '0 0 6px' }}>No devices registered yet</p>
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: 0 }}>
              Enter the serial number from your invoice above to keep its warranty and purchase date to hand.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }} className="hub-two-col">
            {devices.map((d) => (
              <div key={d.id} style={hubCard}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <h3 data-hand="name" style={{ ...hubH3, margin: 0 }}>{d.name}</h3>
                  {d.returnWindowDaysLeft > 0 && (
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        flexShrink: 0,
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        letterSpacing: '.06em',
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: 'var(--color-primary-soft)',
                        color: 'var(--color-primary-strong)',
                      }}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                      RETURN WINDOW: {d.returnWindowDaysLeft}D LEFT
                    </span>
                  )}
                </div>

                <div data-hand="meta" style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '6px 0 4px' }}>
                  Serial {d.serial} · bought {fmtDate(d.purchasedAt)}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: '0 0 16px' }}>
                  {d.manufacturerWarranty ?? 'Manufacturer’s warranty applies. Terms vary by brand.'}
                </div>

                <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 16 }}>
                  Owned for {monthsOwnedLabel(d.purchasedAt)}
                  {d.orderNo ? ` · Order ${d.orderNo}` : ''}
                </div>
                {d.hasBattery && (
                  <details style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--color-text-muted)', marginBottom: 16 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--color-text)', fontWeight: 600, padding: '4px 0' }}>Test how much it still holds</summary>
                    Charge it full, then charge your phone from it and count the full charges until it runs out. Do it once now and again in a year: fewer charges means the battery is ageing.
                    For a long life, keep it out of a hot car and top it up every few months.
                  </details>
                )}

                {d.spec && (
                  <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginBottom: 16 }}>{d.spec}</div>
                )}

                <Link
                  href="/shop?category=accessories"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: 42,
                    borderRadius: 999,
                    border: '1.5px solid var(--ke-green-500)',
                    color: 'var(--color-primary-strong)',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 600,
                    fontSize: 13.5,
                    textDecoration: 'none',
                  }}
                >
                  Shop accessories
                </Link>
              </div>
            ))}
          </div>
        )}
        </Handoff>
      </div>
    </>
  )
}
