import Image from 'next/image'
import ServiceStatusBadge from '@/components/ServiceStatusBadge'
import { SERVICES as SERVICE_STATUS, type ServiceId } from '@/lib/serviceStatus'
import Link from 'next/link'
import { ArrowRight, Recycle, Wrench, HeartHandshake, Sparkles } from 'lucide-react'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Reveal from '@/app/_design-system/Reveal'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'About us',
  description: 'Who we are, how we started at Kingston markets, and what is open today.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'About' }])

const overline = {
  fontFamily: 'var(--font-mono)',
  fontSize: 12,
  letterSpacing: '.3em',
  color: 'var(--ke-accent-text)',
} as const

const VALUES = [
  { icon: Recycle, title: 'Replacement that is simple', body: 'If it arrives faulty, tell us within 14 days and we replace or refund it. After that the maker’s own warranty applies.' },
  { icon: Wrench, title: 'Delivery to every parish', body: 'Our own courier in Kingston, St. Andrew and St. Catherine, Knutsford Express everywhere else, or collect in Kingston for free.' },
  { icon: HeartHandshake, title: 'People first', body: 'We started hand to hand at Kingston markets. Real support from real people is still the standard we answer to.' },
  { icon: Sparkles, title: 'Straight answers', body: 'If nothing we sell will run your fridge, we say so. If we don’t know a figure, we say that too.' },
]

const PHASES = [
  { tag: 'PHASE 01 · TODAY', title: 'Portable energy', body: 'Power banks, chargers, cables and accessories, dependable power for everyday life across Jamaica.' },
  { tag: 'PHASE 02 · NEXT', title: 'Renewable energy', body: 'Solar-ready power stations and home storage, bringing clean generation within reach of every household.' },
  { tag: 'PHASE 03 · HORIZON', title: 'Smart energy', body: 'Connected homes that generate, store and balance their own power, energy that manages itself.' },
]

export default function About() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        {/* Hero */}
        <section style={{ maxWidth: 1240, margin: '0 auto', padding: '96px var(--ke-gutter) 40px' }}>
          <Reveal>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'clamp(38px,6vw,68px)',
                lineHeight: 1.02,
                letterSpacing: '-.03em',
                color: 'var(--ke-ink-strong)',
                margin: '18px 0 0',
                maxWidth: 900,
              }}
            >
              A Kingston shop for power you can count on.
            </h1>
            <p style={{ fontSize: 18, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .72)', margin: '24px 0 0', maxWidth: 620 }}>
              Kingston Energies sells power banks, chargers and backup from makers like Anker, UGREEN and Charmast, and
              builds free tools for bills, solar, storms and electric cars. Every sale has a real person in Kingston behind it.
            </p>
          </Reveal>
        </section>

        {/* Story band with photo */}
        <section style={{ position: 'relative', height: '70vh', minHeight: 480, overflow: 'hidden', margin: '24px 0' }}>
          <Image src="/images/brand-card.jpg" alt="Kingston Energies" fill style={{ objectFit: 'cover', objectPosition: 'center 40%' }} sizes="100vw" />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,rgb(var(--ke-bg-rgb) / .97) 0,rgb(var(--ke-bg-rgb) / .94) min(640px,100%),rgb(var(--ke-bg-rgb) / .79) calc(640px + .25*(max(1100px,100%) - 640px)),rgb(var(--ke-bg-rgb) / .47) calc(640px + .5*(max(1100px,100%) - 640px)),rgb(var(--ke-bg-rgb) / .15) calc(640px + .75*(max(1100px,100%) - 640px)),rgb(var(--ke-bg-rgb) / 0) max(1100px,100%))' }} />
          <div style={{ position: 'relative', maxWidth: 1240, margin: '0 auto', padding: '0 var(--ke-gutter)', height: '100%', display: 'flex', alignItems: 'center' }}>
            <Reveal style={{ maxWidth: 560 }}>
              <div style={{ ...overline, letterSpacing: '.3em' }}>EST. KINGSTON&nbsp;·&nbsp;JAMAICA</div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(30px,5vw,52px)', lineHeight: 1.05, letterSpacing: '-.02em', color: 'var(--ke-ink-strong)', margin: '18px 0 0' }}>
                Born at the market.
                <br />
                Still easy to reach.
              </h2>
              <p style={{ fontSize: 16.5, lineHeight: 1.7, color: 'rgb(var(--ke-text-rgb) / .78)', margin: '20px 0 0' }}>
                We began hand to hand, at markets and pop-ups, keeping real people charged when it mattered. That
                closeness to customers shaped everything: honest pricing, products that last, and support you can
                actually reach. As we grow into renewable and smart energy, that market-stall standard travels with us.
              </p>
            </Reveal>
          </div>
        </section>

        {/* Values bento */}
        <section style={{ maxWidth: 1240, margin: '0 auto', padding: '56px var(--ke-gutter)' }}>
          <Reveal>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(28px,4.5vw,44px)', letterSpacing: '-.02em', color: 'var(--ke-ink-strong)', margin: '16px 0 40px' }}>
              What you can expect
            </h2>
          </Reveal>
          <div className="kp-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            {VALUES.map((v, i) => {
              const Icon = v.icon
              return (
                <Reveal key={v.title} delayMs={i * 80}>
                  <div style={{ background: 'var(--ke-dark-card)', border: '1px solid var(--ke-dark-hairline)', borderRadius: 20, padding: 28, height: '100%' }}>
                    <span style={{ display: 'inline-flex', width: 44, height: 44, borderRadius: 12, background: 'rgba(147,201,63,.14)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon size={20} color="var(--ke-green-400)" />
                    </span>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 20, color: 'var(--ke-ink-strong)', margin: '18px 0 0' }}>{v.title}</h3>
                    <p style={{ fontSize: 15, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .66)', margin: '10px 0 0' }}>{v.body}</p>
                  </div>
                </Reveal>
              )
            })}
          </div>
        </section>

        {/* Roadmap phases */}
        <section id="roadmap" style={{ maxWidth: 1240, margin: '0 auto', padding: '40px var(--ke-gutter) 64px', scrollMarginTop: 80 }}>
          <Reveal>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(28px,4.5vw,44px)', letterSpacing: '-.02em', color: 'var(--ke-ink-strong)', margin: '16px 0 40px' }}>
              Where we are going
            </h2>
          </Reveal>
          <div className="kp-3col" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18 }}>
            {PHASES.map((p, i) => (
              <Reveal key={p.title} delayMs={i * 90}>
                <div style={{ borderTop: '2px solid var(--ke-green-400)', paddingTop: 20, height: '100%' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '.2em', color: 'var(--ke-accent-text)' }}>{p.tag}</div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: 'var(--ke-ink-strong)', margin: '12px 0 0' }}>{p.title}</h3>
                  <p style={{ fontSize: 15, lineHeight: 1.65, color: 'rgb(var(--ke-text-rgb) / .66)', margin: '10px 0 0' }}>{p.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Where each service stands today — same source as every other page (lib/serviceStatus.ts). */}
        <section aria-labelledby="ab-status" style={{ maxWidth: 1240, margin: '0 auto', padding: '0 var(--ke-gutter) 64px' }}>
          <h2 id="ab-status" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, color: 'var(--ke-ink-strong)', margin: '0 0 16px' }}>Where things stand today</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
            {(Object.keys(SERVICE_STATUS) as ServiceId[]).map((id) => (
              <li key={id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'center', padding: '12px 16px', borderRadius: 14, background: 'rgb(var(--ke-fg-rgb) / .04)', border: '1px solid rgb(var(--ke-fg-rgb) / .08)' }}>
                <span style={{ color: 'var(--ke-ink-strong)', fontWeight: 600 }}>{SERVICE_STATUS[id].name}</span>
                <ServiceStatusBadge id={id} />
              </li>
            ))}
          </ul>
        </section>

        {/* CTA */}
        <section data-ke-mode="dark" style={{ background: 'var(--gradient-deep)' }}>
          <div style={{ maxWidth: 1240, margin: '0 auto', padding: 'clamp(64px,10vw,120px) var(--ke-gutter)', textAlign: 'center' }}>
            <Reveal>
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(32px,5vw,56px)', letterSpacing: '-.025em', color: 'var(--ke-ink-strong)', lineHeight: 1.05, margin: 0 }}>
                Need a hand choosing?
              </h2>
              <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', marginTop: 28 }}>
                <Link href="/shop" style={ctaPrimary}>
                  Go to the shop <ArrowRight size={17} />
                </Link>
                <Link href="/contact" style={ctaGhost}>
                  Get in touch
                </Link>
              </div>
            </Reveal>
          </div>
        </section>
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const ctaPrimary = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  height: 52,
  padding: '0 26px',
  borderRadius: 999,
  background: '#fff',
  color: 'var(--ke-ink)',
  fontFamily: 'var(--font-display)',
  fontWeight: 700,
  fontSize: 15,
} as const

const ctaGhost = {
  display: 'inline-flex',
  alignItems: 'center',
  height: 52,
  padding: '0 26px',
  borderRadius: 999,
  border: '1.5px solid rgb(var(--ke-fg-rgb) / .4)',
  color: 'var(--ke-ink-strong)',
  fontFamily: 'var(--font-display)',
  fontWeight: 600,
  fontSize: 15,
} as const
