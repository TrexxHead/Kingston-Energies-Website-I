import Link from 'next/link'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'Guides',
  description: 'Plain guides to backup power and going solar in Jamaica.',
}

const GUIDES = [
  { href: '/guides/what-will-this-power', title: 'What will this power?', body: 'What a power bank or station can run, what it can’t, and how to read the label.' },
  { href: '/guides/going-solar', title: 'Going solar', body: 'Every step from your JPS bill to switch-on, and the papers you should be given.' },
  { href: '/home-charging', title: 'Charging a car at home', body: 'Wall socket or wall charger, what it adds to the bill, and what an electrician needs to check.' },
  { href: '/faq', title: 'Questions people ask us', body: 'Delivery, payment, warranty and returns.' },
]

export default function GuidesPage() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Guides' }])} />
      <Navbar />
      <main style={{ maxWidth: 820, margin: '0 auto', padding: 'clamp(110px,14vh,150px) 20px 96px' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(42px,6vw,68px)', letterSpacing: '-.035em', lineHeight: 1, margin: '0 0 32px', color: 'var(--ke-ink-strong)' }}>Guides</h1>
        {GUIDES.map((g) => (
          <Link key={g.href} href={g.href} style={{ display: 'block', padding: '22px 0', borderTop: '1px solid rgb(var(--ke-fg-rgb) / .16)', color: 'inherit', textDecoration: 'none' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, letterSpacing: '-.02em', margin: 0, color: 'var(--ke-ink-strong)', textDecoration: 'underline', textDecorationThickness: 1, textUnderlineOffset: 5 }}>{g.title}</h2>
            <p style={{ margin: '8px 0 0', fontSize: 16.5, lineHeight: 1.55 }}>{g.body}</p>
          </Link>
        ))}
      </main>
      <Footer showCta={false} />
    </div>
  )
}
