import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import ManageBooking from './ManageBooking'

export const metadata = {
  title: 'Manage your booking',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function ManageBookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <section style={{ maxWidth: 760, margin: '0 auto', padding: '64px 20px 24px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.3em', color: 'var(--ke-accent-text)' }}>YOUR BOOKING</div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(30px,5vw,46px)', lineHeight: 1.06, letterSpacing: '-.03em', color: 'var(--ke-ink-strong)', margin: '14px 0 0' }}>Move, cancel or add to your calendar</h1>
        </section>
        <section style={{ maxWidth: 760, margin: '0 auto', padding: '0 20px 80px' }}>
          <ManageBooking token={token} />
        </section>
      </main>
      <Footer />
    </div>
  )
}
