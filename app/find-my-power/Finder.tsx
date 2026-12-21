'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, RotateCcw, Mail, Check, AlertTriangle } from 'lucide-react'
import type { ShopProduct } from '@/lib/catalog'
import { fmt } from '@/lib/catalog'
import { DEVICES, recommend, type Answers, type DeviceId, type Duration, type Goal } from '@/lib/shop/recommend'
import { analytics } from '@/lib/analytics'

const overline = {
  fontFamily: 'var(--font-mono)',
  fontSize: 12,
  letterSpacing: '.3em',
  color: 'var(--ke-accent-text)',
} as const

const GOALS: { id: Goal; label: string; devices: DeviceId[] }[] = [
  { id: 'phone', label: 'My phone dies before the day is out', devices: ['usbc_phone'] },
  { id: 'fast', label: 'I need to charge my devices faster', devices: ['usbc_phone'] },
  { id: 'outage', label: 'The power goes out and I want backup', devices: ['router', 'lights'] },
  { id: 'offgrid', label: 'I want off-grid or solar backup', devices: ['router', 'lights'] },
]

const muted = { fontSize: 14, color: 'rgb(var(--ke-text-rgb) / .68)', lineHeight: 1.55 } as const
const qLabel = { display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, color: 'var(--ke-ink-strong)', margin: '0 0 8px' } as const
const field = { border: 'none', padding: 0, margin: '0 0 22px', minWidth: 0 } as const

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      style={{
        padding: '8px 13px', borderRadius: 999, cursor: 'pointer', fontSize: 13.5,
        border: `1.5px solid ${on ? 'var(--ke-green-400)' : 'var(--ke-dark-hairline)'}`,
        background: on ? 'rgba(95,184,74,.16)' : 'var(--ke-dark-card)', color: 'var(--ke-ink-strong)', fontWeight: on ? 600 : 400,
      }}
    >
      {children}
    </button>
  )
}

export default function Finder({ products }: { products: ShopProduct[] }) {
  const [step, setStep] = useState<'goal' | 'details' | 'result'>('goal')
  const [a, setA] = useState<Answers>({ goal: 'phone', devices: ['usbc_phone'], atOnce: 1, duration: 'day', portable: true, budget: null, fast: false, emergency: false, needAc: 'unsure', hasSolar: 'none' })
  const [budgetText, setBudgetText] = useState('')
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const set = (patch: Partial<Answers>) => setA((x) => ({ ...x, ...patch }))
  const toggleDevice = (d: DeviceId) => set({ devices: a.devices.includes(d) ? a.devices.filter((x) => x !== d) : [...a.devices, d] })
  const result = useMemo(() => (step === 'result' ? recommend(a, products) : null), [step, a, products])
  useEffect(() => {
    if (result) analytics.trackFinderComplete('find_my_power', result.picks.length)
  }, [result])

  async function emailMyResult() {
    if (!email.trim() || !result) return
    setSubmitting(true)
    try {
      const summary = result.picks.length ? result.picks.map((p) => `${p.title}: ${p.product.name} (${fmt(p.product.price)})`).join('; ') : `No fit: ${result.noFit?.reason}`
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Find my power visitor',
          email: email.trim(),
          message: `Find my power result. Need: ${GOALS.find((g) => g.id === a.goal)?.label}. Devices: ${a.devices.join(', ') || 'none given'}. ${summary}. Please follow up.`,
        }),
      })
      if (res.ok) (setSent(true), analytics.trackEnquiry('find_my_power'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section style={{ maxWidth: 760, margin: '0 auto', padding: '96px 24px 120px' }}>
      <div style={overline}>FIND MY POWER</div>
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(34px,6vw,52px)', lineHeight: 1.05, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '18px 0 8px' }}>
        {step === 'goal' ? 'What are you trying to solve?' : step === 'details' ? 'A few details.' : result?.picks.length ? 'Here’s what fits.' : 'An honest answer.'}
      </h1>

      {step === 'goal' && (
        <>
          <p style={{ ...muted, fontSize: 16, margin: '0 0 32px' }}>Pick the one closest to your situation — then a few quick details so we can match it to what we actually stock.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {GOALS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => { set({ goal: g.id, devices: g.devices, needAc: g.id === 'outage' || g.id === 'offgrid' ? 'unsure' : 'no', portable: g.id === 'phone' || g.id === 'fast', emergency: g.id === 'outage' }); setStep('details') }}
                style={{ textAlign: 'left', padding: '18px 22px', borderRadius: 16, border: '1.5px solid var(--ke-dark-hairline)', background: 'var(--ke-dark-card)', color: 'var(--ke-ink-strong)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 15.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
              >
                {g.label}
                <ArrowRight size={16} color="var(--ke-green-400)" style={{ flexShrink: 0 }} />
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'details' && (
        <form
          data-testid="fmp-details"
          onSubmit={(e) => { e.preventDefault(); const b = Number(budgetText.replace(/[^\d.]/g, '')); set({ budget: b > 0 ? b : null }); setStep('result') }}
          style={{ marginTop: 18 }}
        >
          <p style={{ ...muted, margin: '0 0 22px' }}>Everything is optional — skip what you don’t know.</p>
          <fieldset style={field}>
            <legend style={qLabel}>What do you want to keep charged or running?</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {DEVICES.map((d) => <Chip key={d.id} on={a.devices.includes(d.id)} onClick={() => toggleDevice(d.id)}>{d.label}</Chip>)}
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>How many need charging at the same time?</legend>
            <div style={{ display: 'flex', gap: 8 }}>
              {([1, 2, 3] as const).map((n) => <Chip key={n} on={a.atOnce === n} onClick={() => set({ atOnce: n })}>{n === 3 ? '3 or more' : n}</Chip>)}
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>How long do you usually go without power?</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {([['hours', 'A few hours'], ['day', 'About a day'], ['days', 'Several days']] as [Duration, string][]).map(([id, l]) => <Chip key={id} on={a.duration === id} onClick={() => set({ duration: id })}>{l}</Chip>)}
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>Carry it around, or keep it at home?</legend>
            <div style={{ display: 'flex', gap: 8 }}>
              <Chip on={a.portable} onClick={() => set({ portable: true })}>Carry it</Chip>
              <Chip on={!a.portable} onClick={() => set({ portable: false })}>Stays at home</Chip>
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>Do you need a normal wall socket (AC) on it?</legend>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['yes', 'no', 'unsure'] as const).map((v) => <Chip key={v} on={a.needAc === v} onClick={() => set({ needAc: v })}>{v === 'unsure' ? 'Not sure' : v === 'yes' ? 'Yes' : 'No'}</Chip>)}
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>Anything else?</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Chip on={a.fast} onClick={() => set({ fast: !a.fast })}>Fast charging matters</Chip>
              <Chip on={a.emergency} onClick={() => set({ emergency: !a.emergency })}>I’m preparing for emergencies</Chip>
            </div>
          </fieldset>
          <fieldset style={field}>
            <legend style={qLabel}>Do you already own a solar panel or battery?</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {([['none', 'Neither'], ['panel', 'Solar panel'], ['battery', 'Battery / power station'], ['both', 'Both']] as const).map(([id, l]) => <Chip key={id} on={a.hasSolar === id} onClick={() => set({ hasSolar: id })}>{l}</Chip>)}
            </div>
          </fieldset>
          <div style={field}>
            <label htmlFor="fmp-budget" style={qLabel}>Maximum budget (J$)</label>
            <input id="fmp-budget" inputMode="numeric" placeholder="Optional, e.g. 10,000" value={budgetText} onChange={(e) => setBudgetText(e.target.value)}
              style={{ width: 220, padding: '11px 14px', borderRadius: 10, border: '1px solid rgb(var(--ke-fg-rgb) / .14)', background: 'rgb(var(--ke-fg-rgb) / .04)', color: 'var(--ke-ink-strong)', fontSize: 14 }} />
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="submit" style={{ ...ctaPrimary, border: 'none', cursor: 'pointer' }}>Show my options <ArrowRight size={16} /></button>
            <button type="button" onClick={() => setStep('goal')} style={ctaGhost}><RotateCcw size={15} /> Back</button>
          </div>
        </form>
      )}

      {step === 'result' && result && (
        <div data-testid="fmp-result" style={{ marginTop: 10 }}>
          {result.noFit && (
            <div data-testid="fmp-nofit" style={{ background: 'var(--ke-dark-card)', border: '1px solid rgba(247,148,30,.5)', borderRadius: 20, padding: 24 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: 'var(--ke-amber-text)', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>
                <AlertTriangle size={18} /> Nothing we sell is right for this yet
              </div>
              <p style={{ ...muted, color: 'rgb(var(--ke-text-rgb) / .85)', margin: '10px 0 8px' }}>{result.noFit.reason}</p>
              <p style={{ ...muted, margin: '0 0 16px' }}>{result.noFit.nextStep}</p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link href="/storm-ready#backup-runtime" style={ctaPrimary}>Open the backup calculator <ArrowRight size={16} /></Link>
                <Link href="/contact" style={ctaGhost}>Ask us</Link>
              </div>
            </div>
          )}
          <div style={{ display: 'grid', gap: 14 }}>
            {result.picks.map((p) => (
              <article key={p.role} data-testid={`fmp-pick-${p.role}`} style={{ background: 'var(--ke-dark-card)', border: '1px solid var(--ke-dark-hairline)', borderRadius: 20, padding: 22 }}>
                <div style={{ ...overline, fontSize: 11 }}>{p.title.toUpperCase()}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline', marginTop: 8 }}>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 21, color: 'var(--ke-ink-strong)', margin: 0 }}>{p.product.name}</h2>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20, color: 'var(--ke-ink-strong)' }}>{fmt(p.product.price)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: p.product.inStock ? 'var(--ke-accent-text)' : 'var(--ke-amber-text)', marginTop: 4 }}>{p.stock}</div>
                <ul style={{ margin: '12px 0 0', paddingLeft: 18, color: 'rgb(var(--ke-text-rgb) / .85)', fontSize: 14, lineHeight: 1.55 }}>
                  {p.why.map((w) => <li key={w}>{w}</li>)}
                </ul>
                <p style={{ ...muted, margin: '10px 0 0' }}><strong style={{ color: 'var(--ke-ink-strong)' }}>What to expect:</strong> {p.performance}</p>
                {p.limits.length > 0 && <p style={{ ...muted, margin: '6px 0 0' }}><strong style={{ color: 'var(--ke-amber-text)' }}>Limits:</strong> {p.limits.join(' ')}</p>}
                {p.accessories.length > 0 && (
                  <p style={{ ...muted, margin: '6px 0 0' }}>
                    <strong style={{ color: 'var(--ke-ink-strong)' }}>You may also need:</strong>{' '}
                    {p.accessories.map((x, i) => <span key={x.product.id}>{i > 0 && '; '}<Link href={`/product/${x.product.id}`} onClick={() => analytics.trackRecommendationClick('find_my_power_accessory', x.product.id)} style={{ color: 'var(--ke-accent-text)', textDecoration: 'underline' }}>{x.product.name}</Link> ({fmt(x.product.price)}) — {x.why}</span>)}
                  </p>
                )}
                {p.alternatives.length > 0 && (
                  <p style={{ ...muted, margin: '6px 0 0', fontSize: 13 }}>Also consider: {p.alternatives.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link href={`/product/${x.id}`} onClick={() => analytics.trackRecommendationClick('find_my_power_alternative', x.id)} style={{ color: 'rgb(var(--ke-text-rgb) / .9)', textDecoration: 'underline' }}>{x.name}</Link></span>)}</p>
                )}
                <Link href={`/product/${p.product.id}`} onClick={() => analytics.trackRecommendationClick('find_my_power', p.product.id)} style={{ ...ctaPrimary, marginTop: 14, height: 42 }}>View details <ArrowRight size={15} /></Link>
              </article>
            ))}
          </div>
          {result.notes.map((n) => <p key={n} style={{ ...muted, marginTop: 14 }}>{n}</p>)}
          <p style={{ ...muted, fontSize: 12.5, marginTop: 14 }}>
            Picks use each product’s listed capacity, ports and output, and published phone battery sizes. Nothing here is a guarantee of runtime — the product page shows what’s verified.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" onClick={() => setStep('details')} style={ctaGhost}>Change my answers</button>
            <button type="button" onClick={() => { setStep('goal'); setSent(false) }} style={ctaGhost}><RotateCcw size={15} /> Start over</button>
          </div>

          {!sent ? (
            <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
              <input type="email" aria-label="Your email" placeholder="Email this result to yourself" value={email} onChange={(e) => setEmail(e.target.value)}
                style={{ flex: 1, minWidth: 0, padding: '11px 14px', borderRadius: 10, border: '1px solid rgb(var(--ke-fg-rgb) / .14)', background: 'rgb(var(--ke-fg-rgb) / .04)', color: 'var(--ke-ink-strong)', fontSize: 14 }} />
              <button type="button" onClick={emailMyResult} disabled={submitting}
                style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '11px 18px', borderRadius: 10, border: '1.5px solid rgb(var(--ke-fg-rgb) / .4)', background: 'transparent', color: 'var(--ke-ink-strong)', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, cursor: submitting ? 'default' : 'pointer', whiteSpace: 'nowrap' }}>
                <Mail size={14} /> {submitting ? 'Sending…' : 'Email it'}
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--ke-accent-text)' }}>
              <Check size={16} /> We&apos;ll follow up shortly.
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const ctaPrimary = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  height: 48,
  padding: '0 22px',
  borderRadius: 999,
  background: '#fff',
  color: 'var(--ke-ink)',
  fontFamily: 'var(--font-display)',
  fontWeight: 700,
  fontSize: 14.5,
} as const

const ctaGhost = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
  height: 48,
  padding: '0 22px',
  borderRadius: 999,
  border: '1.5px solid rgb(var(--ke-fg-rgb) / .4)',
  background: 'transparent',
  color: 'var(--ke-ink-strong)',
  fontFamily: 'var(--font-display)',
  fontWeight: 600,
  fontSize: 14.5,
  cursor: 'pointer',
} as const
