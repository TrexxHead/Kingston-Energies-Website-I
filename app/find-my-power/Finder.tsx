'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, RotateCcw, Mail, Check, AlertTriangle, ChevronDown } from 'lucide-react'
import type { ShopProduct } from '@/lib/catalog'
import { fmt } from '@/lib/catalog'
import { DEVICES, needsAc, recommend, requiredMah, type Answers, type DeviceId, type Duration, type Goal } from '@/lib/shop/recommend'
import { picSrc } from '@/lib/energy/appliancePictures'
import { analytics } from '@/lib/analytics'

const overline = {
  fontFamily: 'var(--font-mono)',
  fontSize: 12,
  letterSpacing: '.3em',
  color: 'var(--ke-accent-text)',
} as const

const GOALS: { id: Goal; label: string; short: string }[] = [
  { id: 'phone', label: 'My phone dies before the day is out', short: 'Last the day' },
  { id: 'fast', label: 'I need to charge my devices faster', short: 'Charge faster' },
  { id: 'outage', label: 'The power goes out and I want backup', short: 'Power cuts' },
  { id: 'offgrid', label: 'I want off-grid or solar backup', short: 'Off-grid or solar' },
]
const PIC: Record<DeviceId, string> = { usbc_phone: 'phone', lightning_phone: 'phone', tablet: 'tablet', laptop: 'laptop', router: 'router', fan: 'fan', lights: 'lights', tv: 'tv', fridge: 'fridge', cpap: 'cpap' }
const NAME: Record<DeviceId, string> = { usbc_phone: 'Android or iPhone 15+', lightning_phone: 'iPhone 14 or older', tablet: 'Tablet', laptop: 'Laptop', router: 'Wi-Fi', fan: 'Fan', lights: 'Lights', tv: 'TV', fridge: 'Fridge', cpap: 'CPAP or medical' }
const START: Answers = { goal: 'phone', devices: [], atOnce: 1, duration: 'day', portable: true, budget: null, fast: false, emergency: false, needAc: 'unsure', hasSolar: 'none' }

const muted = { fontSize: 14, color: 'rgb(var(--ke-text-rgb) / .68)', lineHeight: 1.55 } as const

/** One line of small choices; the answer below changes as they're tapped. */
function Pick<T extends string | number | boolean>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <fieldset className="ke-fp-q">
      <legend>{label}</legend>
      {options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}
    </fieldset>
  )
}

/**
 * One page: put what you own in the bag and the answer sits underneath,
 * changing with every tap. The remaining questions only refine it.
 */
export default function Finder({ products }: { products: ShopProduct[] }) {
  const [a, setA] = useState<Answers>(START)
  const [budgetText, setBudgetText] = useState('')
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const bag = useRef<HTMLDivElement>(null)

  const set = (patch: Partial<Answers>) => (setSent(false), setA((x) => ({ ...x, ...patch })))
  const result = useMemo(() => (a.devices.length ? recommend(a, products) : null), [a, products])
  // Counted once the choices settle, not on every tap.
  useEffect(() => {
    if (!result) return
    const t = window.setTimeout(() => analytics.trackFinderComplete('find_my_power', result.picks.length), 4000)
    return () => window.clearTimeout(t)
  }, [result])

  function toggle(d: DeviceId, from: HTMLElement) {
    const adding = !a.devices.includes(d)
    const devices = adding ? [...a.devices, d] : a.devices.filter((x) => x !== d)
    // A fridge doesn't go in a rucksack: things that plug into the wall point to backup at home.
    const wall = devices.some((x) => DEVICES.find((y) => y.id === x)?.ac && x !== 'laptop')
    const goal: Goal = wall && (a.goal === 'phone' || a.goal === 'fast') ? 'outage' : a.goal
    set({ devices, goal, portable: wall ? false : a.portable })
    const img = from.querySelector('img')
    if (!adding || !img || !bag.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const s = img.getBoundingClientRect()
    const e = bag.current.getBoundingClientRect()
    const ghost = img.cloneNode() as HTMLImageElement
    Object.assign(ghost.style, { position: 'fixed', left: `${s.left}px`, top: `${s.top}px`, width: `${s.width}px`, height: `${s.height}px`, zIndex: '60', pointerEvents: 'none', margin: '0' })
    document.body.appendChild(ghost)
    const [dx, dy] = [e.left + e.width / 2 - s.left - s.width / 2, e.top + e.height / 2 - s.top - s.height / 2]
    const fly = ghost.animate(
      [{ transform: 'none' }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) scale(.85)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: 0.2 }],
      { duration: 420, easing: 'cubic-bezier(.4,0,.3,1)' },
    )
    fly.onfinish = fly.oncancel = () => {
      ghost.remove()
      bag.current?.querySelector('img')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07,.95)' }, { transform: 'scale(1)' }], { duration: 220 })
    }
  }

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

  const wall = a.devices.length > 0 && needsAc(a)
  const small = a.devices.some((d) => DEVICES.find((x) => x.id === d)?.mah)
  return (
    <section className="ke-fp">
      <style>{CSS}</style>
      <h1>What do you need to keep going?</h1>
      <p className="ke-fp-lead">Tap what you own. We’ll match it to what we actually stock.</p>

      <div className="ke-fp-top" data-testid="fmp-details">
        <div className="ke-fp-tiles" role="group" aria-label="What you want to charge or run">
          {DEVICES.map((d) => (
            <button key={d.id} type="button" aria-pressed={a.devices.includes(d.id)} onClick={(e) => toggle(d.id, e.currentTarget)} data-testid={`fmp-${d.id}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picSrc(PIC[d.id])} alt="" width={64} height={64} />
              <span>{NAME[d.id]}</span>
            </button>
          ))}
        </div>
        <div className="ke-fp-bag" ref={bag} aria-live="polite" data-testid="fmp-bag">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picSrc('bag')} alt="" width={150} height={150} />
          {!a.devices.length ? (
            <p>Your bag is empty.</p>
          ) : (
            <p>
              <strong>{a.devices.length === 1 ? '1 thing' : `${a.devices.length} things`} to power</strong>
              {wall ? 'Needs a unit with a wall socket (AC).' : small ? `Needs about ${requiredMah(a).toLocaleString('en-JM')} mAh for ${a.duration === 'days' ? 'several days' : a.duration === 'day' ? 'a day' : 'a few hours'}.` : 'No wall socket needed.'}
            </p>
          )}
        </div>
      </div>

      <div className="ke-fp-qs">
        <Pick label="What for?" value={a.goal} options={GOALS.map((g) => [g.id, g.short])} onPick={(goal) => set({ goal, portable: goal === 'phone' || goal === 'fast', emergency: goal === 'outage' })} />
        <Pick<Duration> label="How long without power?" value={a.duration} options={[['hours', 'A few hours'], ['day', 'About a day'], ['days', 'Several days']]} onPick={(duration) => set({ duration })} />
        <details className="ke-fp-more">
          <summary>Narrow it down <ChevronDown size={16} aria-hidden /></summary>
          <div className="ke-fp-qs">
            <Pick<1 | 2 | 3> label="How many at the same time?" value={a.atOnce} options={[[1, '1'], [2, '2'], [3, '3 or more']]} onPick={(atOnce) => set({ atOnce })} />
            <Pick label="Carry it, or keep it at home?" value={a.portable} options={[[true, 'Carry it'], [false, 'Stays at home']]} onPick={(portable) => set({ portable })} />
            <Pick<Answers['needAc']> label="Wall socket (AC) on it?" value={a.needAc} options={[['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']]} onPick={(needAc) => set({ needAc })} />
            <Pick label="Fast charging?" value={a.fast} options={[[true, 'It matters'], [false, 'Not fussed']]} onPick={(fast) => set({ fast })} />
            <Pick<Answers['hasSolar']> label="Already own a panel or battery?" value={a.hasSolar} options={[['none', 'Neither'], ['panel', 'Solar panel'], ['battery', 'Battery'], ['both', 'Both']]} onPick={(hasSolar) => set({ hasSolar })} />
            <div className="ke-fp-q">
              <label htmlFor="fmp-budget">Most you’d spend (J$)</label>
              <input id="fmp-budget" inputMode="numeric" placeholder="Optional" value={budgetText} onChange={(e) => { setBudgetText(e.target.value); const b = Number(e.target.value.replace(/[^\d.]/g, '')); set({ budget: b > 0 ? b : null }) }} />
            </div>
          </div>
        </details>
      </div>

      {result && (
        <div data-testid="fmp-result" style={{ marginTop: 28 }}>
          <h2 className="ke-fp-h2">{result.picks.length ? 'Here’s what fits' : 'An honest answer'}</h2>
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
                  <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 21, color: 'var(--ke-ink-strong)', margin: 0 }}>{p.product.name}</h3>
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
          <button type="button" onClick={() => { setA(START); setBudgetText(''); setSent(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }} style={{ ...ctaGhost, marginTop: 10 }}><RotateCcw size={15} /> Start over</button>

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

const CSS = `
.ke-fp{max-width:920px;margin:0 auto;padding:96px 20px 110px}
.ke-fp h1{font-family:var(--font-display);font-weight:800;font-size:clamp(32px,6vw,52px);line-height:1.05;letter-spacing:-.03em;color:var(--ke-ink-strong);margin:12px 0 8px}
.ke-fp-lead{margin:0 0 22px;font-size:16.5px;color:var(--ke-dark-text)}
.ke-fp-top{display:grid;grid-template-columns:minmax(0,1fr) 230px;gap:18px;align-items:start}
.ke-fp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}
.ke-fp-tiles button{display:grid;justify-items:center;align-content:start;gap:6px;min-height:118px;padding:12px 6px 10px;border-radius:18px;border:1.5px solid var(--ke-dark-hairline);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:12.5px;line-height:1.25;text-align:center;cursor:pointer;transition:transform .15s,border-color .15s}
.ke-fp-tiles button:active{transform:scale(.96)}
.ke-fp-tiles button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 14%,var(--ke-dark-card));font-weight:700}
.ke-fp-tiles img{width:64px;height:64px;object-fit:contain}
.ke-fp-bag{position:sticky;top:84px;display:grid;justify-items:center;gap:4px;padding:16px;border-radius:22px;background:color-mix(in srgb,var(--ke-green-400) 9%,var(--ke-dark-card));text-align:center}
.ke-fp-bag p{margin:0;font-size:13.5px;line-height:1.45;color:var(--ke-dark-text)}
.ke-fp-bag strong{display:block;font-family:var(--font-display);font-size:18px;color:var(--ke-ink-strong)}
.ke-fp-qs{display:grid;gap:16px;margin-top:22px}
.ke-fp-q{border:0;padding:0;margin:0;min-width:0;display:flex;flex-wrap:wrap;gap:8px}
.ke-fp-q legend,.ke-fp-q label{padding:0;margin:0 0 8px;font-weight:700;font-size:14.5px;color:var(--ke-ink-strong);width:100%}
.ke-fp-q button{min-height:40px;padding:8px 14px;border-radius:999px;border:1.5px solid var(--ke-dark-hairline);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:14px;cursor:pointer}
.ke-fp-q button[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 16%,var(--ke-dark-card));font-weight:700}
.ke-fp-q input{width:200px;padding:11px 14px;border-radius:12px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:var(--ke-dark-card);color:var(--ke-ink-strong);font-size:16px}
.ke-fp-more>summary{display:inline-flex;align-items:center;gap:6px;min-height:40px;cursor:pointer;color:var(--ke-accent-text);font-weight:600;font-size:14.5px;list-style:none}
.ke-fp-more>summary::-webkit-details-marker{display:none}
.ke-fp-more[open]>summary svg{transform:rotate(180deg)}
.ke-fp-more>.ke-fp-qs{margin-top:10px}
.ke-fp-h2{font-family:var(--font-display);font-weight:800;font-size:28px;letter-spacing:-.02em;color:var(--ke-ink-strong);margin:0 0 14px}
@media (max-width:760px){
.ke-fp-top{grid-template-columns:1fr}
.ke-fp-bag{position:static;grid-template-columns:78px 1fr;justify-items:start;align-items:center;gap:14px;text-align:left;padding:10px 16px}
.ke-fp-bag img{width:78px;height:78px}
}
@media (max-width:380px){.ke-fp-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
`
