import Link from 'next/link'
import Footer from '@/components/Footer'
import Navbar from '@/components/Navbar'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <>
    <Navbar />
    <main
      style={{
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '80px 24px',
        background: 'var(--ke-dark-bg)',
        color: 'var(--ke-dark-text)',
      }}
    >
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(40px,8vw,72px)', letterSpacing: '-.03em', margin: '16px 0 0' }}>
        That page isn’t here
      </h1>
      <p style={{ fontSize: 17, lineHeight: 1.6, color: 'var(--ke-dark-text-muted)', maxWidth: 460, marginTop: 14 }}>
        The link may be old. Search from the menu above, or try one of these.
      </p>
      <div style={{ display: 'flex', gap: 12, marginTop: 30, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link
          href="/"
          style={{ padding: '13px 26px', borderRadius: 999, background: 'var(--color-primary)', color: 'var(--color-primary-contrast)', fontWeight: 600, fontFamily: 'var(--font-display)' }}
        >
          Back home
        </Link>
        <Link
          href="/shop"
          style={{ padding: '13px 26px', borderRadius: 999, border: '1px solid var(--ke-dark-hairline)', color: 'var(--ke-dark-text)', fontWeight: 600, fontFamily: 'var(--font-display)' }}
        >
          Browse the shop
        </Link>
        <Link href="/track" style={{ padding: '13px 26px', borderRadius: 999, border: '1px solid var(--ke-dark-hairline)', color: 'var(--ke-dark-text)', fontWeight: 600, fontFamily: 'var(--font-display)' }}>
          Track an order
        </Link>
      </div>
    </main>
    <Footer showCta={false} />
    </>
  )
}
