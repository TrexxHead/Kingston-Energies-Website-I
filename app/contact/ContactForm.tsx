'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Mail, MapPin, Phone } from 'lucide-react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import WhatsAppButton from '@/components/WhatsAppButton'
import { Button, Field, inputStyle } from '@/components/shop/ui'
import { analytics } from '@/lib/analytics'
import { PICKUP_LOCATIONS } from '@/lib/delivery'
import { whatsappChatUrl } from '@/lib/whatsapp'
import { postContact } from './send'

const REASONS = ['A question before I buy', 'An order I placed', 'Something faulty', 'Solar or home backup', 'Business', 'Something else']
const PRESET: Record<string, string> = { solar: 'Solar or home backup', business: 'Business' }

/** Contact us: the fast ways first, then a short message form that says so when it didn't send. */
export default function ContactForm() {
  const wanted = useSearchParams().get('for') ?? ''
  const [reason, setReason] = useState(PRESET[wanted] ?? REASONS[0])
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const get = (k: string) => String(f.get(k) ?? '').trim()
    setState('busy')
    setError(null)
    const problem = await postContact({ name: get('name'), email: get('email'), phone: get('phone'), message: `About: ${reason}\n\n${get('message')}` })
    analytics.trackFormSubmission('contact_form', !problem)
    setError(problem)
    setState(problem ? 'idle' : 'done')
  }

  return (
    <div style={{ fontFamily: 'var(--font-body)', background: 'var(--color-bg)', color: 'var(--color-text)', minHeight: '100vh' }}>
      <style>{CSS}</style>
      <Navbar />
      <main className="ke-ct">
        <div className="ke-ct-ways">
          <h1>Contact us</h1>
          <p>{whatsappChatUrl() ? 'WhatsApp is quickest. Send a photo if something is wrong.' : 'Calling is quickest. For anything with a photo, email us.'}</p>
          <WhatsAppButton style={{ height: 54, fontSize: 16.5, padding: '0 26px' }} />
          <ul className="ke-ct-list">
            <li><Phone size={19} aria-hidden /><a href="tel:+18763389958">876-338-9958</a></li>
            <li><Mail size={19} aria-hidden /><a href="mailto:kingstonenergygroup@outlook.com">kingstonenergygroup@outlook.com</a></li>
            {PICKUP_LOCATIONS.map((p) => (
              <li key={p.name}><MapPin size={19} aria-hidden /><span><strong>{p.name}</strong><br />{p.address}. Pickup point: come once we’ve messaged you that your order is ready.</span></li>
            ))}
          </ul>
          <p>Checking on a delivery? <Link href="/track">Track an order</Link></p>
        </div>

        {state === 'done' ? (
          <div role="status" className="ke-ct-form" data-testid="contact-done">
            <h2>We have your message</h2>
            <p>We’ll reply by email or phone. If it can’t wait, call us.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="ke-ct-form">
            <h2>Send a message</h2>
            <Field label="What is it about?">
              <select value={reason} onChange={(e) => setReason(e.target.value)} style={inputStyle}>
                {REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Message" hint={reason === 'An order I placed' || reason === 'Something faulty' ? 'Include your order number if you have it.' : undefined}>
              <textarea name="message" required maxLength={1800} rows={5} style={{ ...inputStyle, height: 'auto', padding: '12px 14px', resize: 'vertical' }} />
            </Field>
            <div className="ke-ct-two">
              <Field label="Your name"><input name="name" required autoComplete="name" maxLength={120} style={inputStyle} /></Field>
              <Field label="Phone (optional)"><input name="phone" type="tel" autoComplete="tel" maxLength={40} style={inputStyle} /></Field>
            </div>
            <Field label="Email"><input name="email" type="email" required autoComplete="email" maxLength={160} style={inputStyle} /></Field>
            {error && <p role="alert" className="ke-ct-err">{error}</p>}
            <Button type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send message'}</Button>
            <p className="ke-ct-quote">Pricing several items? <Link href="/contact/quote">Build a quote request</Link></p>
          </form>
        )}
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-ct{max-width:1240px;margin:0 auto;padding:clamp(104px,14vh,150px) var(--ke-gutter) 96px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:clamp(36px,7vw,100px);align-items:start}
.ke-ct h1{font-family:var(--font-display);font-weight:800;font-size:clamp(42px,6vw,68px);letter-spacing:-.035em;line-height:1;margin:0}
.ke-ct h2{font-family:var(--font-display);font-weight:700;font-size:24px;letter-spacing:-.02em;margin:0}
.ke-ct-ways>p{font-size:17px;line-height:1.55;margin:16px 0 22px;max-width:32em}
.ke-ct-list{list-style:none;margin:28px 0 0;padding:0}
.ke-ct-list li{display:flex;gap:14px;align-items:flex-start;padding:13px 0;border-top:1px solid var(--color-border);font-size:16px;line-height:1.5}
.ke-ct-list svg{flex:none;margin-top:2px;color:var(--color-primary-strong)}
.ke-ct-ways a:not([style]),.ke-ct-quote a{color:var(--color-primary-strong);text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
.ke-ct-form{display:grid;gap:18px;padding:clamp(20px,3vw,34px);border-radius:24px;border:1px solid var(--color-border);background:var(--color-surface)}
.ke-ct-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.ke-ct-err{margin:0;padding:12px 16px;border-radius:12px;background:var(--color-warning-soft);border:1px solid var(--color-warning);font-size:15px;line-height:1.5}
.ke-ct-quote{margin:0;font-size:15px}
@media (max-width:900px){.ke-ct{grid-template-columns:minmax(0,1fr);padding:96px 20px 64px}}
@media (max-width:480px){.ke-ct-two{grid-template-columns:1fr}}
`
