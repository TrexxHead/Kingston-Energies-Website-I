import Link from 'next/link'
import { SERVICES as STATUS, STATUS_LABEL, canOrder, type ServiceId } from '@/lib/serviceStatus'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import PageHead from '@/components/PageHead'
import ClosingBanner from '@/components/ClosingBanner'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'

export const metadata = {
  title: 'Services',
  description: 'What you can buy, book or plan with Kingston Energies today, and what is still to come.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Services' }])

const SHOP = [
  { img: '/images/powerbank-hand.jpg', title: 'Power banks', href: '/shop?category=powerbanks' },
  { img: '/images/charger-cable.jpg', title: 'Chargers', href: '/shop?category=chargers' },
  { img: '/images/pouch-open.jpg', title: 'Accessories', href: '/shop?category=accessories' },
]

const HELP: { img: string; title: string; body: string; href: string; cta: string }[] = [
  { img: '/images/pay-transaction.jpg', title: 'Bulk and business orders', body: 'Choose products and quantities, and we send one quote for the lot.', href: '/bulk-corporate', cta: 'Build an order' },
  { img: '/images/energy/home-day.webp', title: 'Site visits', body: 'We come and look at the roof, the wiring or the outage problem.', href: '/book', cta: 'Book a visit' },
  { img: '/images/energy/outage.webp', title: 'Power for a business', body: 'See what one outage costs you, then decide what is worth backing up.', href: '/business-power-continuity', cta: 'Work out the cost' },
  { img: '/images/energy/rooftop.webp', title: 'Solar planning', body: 'Size panels and a battery from your JPS bill, with every figure shown.', href: '/solar/design', cta: 'Design a system' },
]

const LATER = (['solar_install', 'home_charger_install', 'smart_energy'] as ServiceId[]).filter((id) => !canOrder(id))

export default function Services() {
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <style>{CSS}</style>
      <Navbar />
      <main>
        <PageHead title="What we can do for you"><p>Things to buy, visits to book and plans to make. What isn’t open yet is at the bottom, and says so.</p></PageHead>
        <div className="ke-sv">
          <section aria-labelledby="sv-shop">
            <h2 id="sv-shop">From the shop</h2>
            <ul className="ke-sv-shop">
              {SHOP.map((s) => (
                <li key={s.href}><Link href={s.href}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt="" loading="lazy" />
                  <strong>{s.title}</strong>
                </Link></li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="sv-help">
            <h2 id="sv-help">For your home or business</h2>
            <ul className="ke-sv-help">
              {HELP.map((s) => (
                <li key={s.href}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt="" loading="lazy" />
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                    <Link href={s.href}>{s.cta}</Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          {LATER.length > 0 && (
            <section aria-labelledby="sv-later">
              <h2 id="sv-later">Not open yet</h2>
              <ul className="ke-sv-later">
                {LATER.map((id) => <li key={id}><strong>{STATUS[id].name}</strong><span>{STATUS_LABEL[STATUS[id].status]}</span></li>)}
              </ul>
              <p><Link href="/contact?for=solar">Tell us you’re interested</Link> and we’ll contact you first.</p>
            </section>
          )}
        </div>
        <ClosingBanner title="Not sure what you need?" primary={{ href: '/find-my-power', label: 'Find my power' }} secondary={{ href: '/contact', label: 'Ask us' }} />
      </main>
      <Footer showCta={false} />
    </div>
  )
}

const CSS = `
.ke-sv{max-width:1160px;margin:0 auto;padding:0 var(--ke-gutter) clamp(56px,8vw,100px);display:grid;gap:clamp(44px,6vw,80px)}
.ke-sv h2{margin:0 0 20px;font-family:var(--font-display);font-weight:800;font-size:clamp(24px,3.4vw,34px);letter-spacing:-.025em;color:var(--ke-ink-strong)}
.ke-sv ul{list-style:none;margin:0;padding:0}
.ke-sv img{display:block;width:100%;object-fit:cover}
.ke-sv-shop{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.ke-sv-shop a{display:block;text-decoration:none}
.ke-sv-shop img{aspect-ratio:4/5;border-radius:20px}
.ke-sv-shop strong{display:block;margin-top:10px;font-family:var(--font-display);font-size:18px;color:var(--ke-ink-strong)}
.ke-sv-help{display:grid;grid-template-columns:1fr 1fr;gap:32px 28px}
.ke-sv-help img{aspect-ratio:16/10;border-radius:20px}
.ke-sv-help h3{margin:16px 0 0;font-family:var(--font-display);font-weight:700;font-size:22px;letter-spacing:-.02em;color:var(--ke-ink-strong)}
.ke-sv-help p{margin:6px 0 10px;font-size:16px;line-height:1.5}
.ke-root .ke-sv-help a,.ke-root .ke-sv>section>p a{display:inline-flex;align-items:center;min-height:32px;font-weight:700;color:var(--ke-accent-text);text-decoration:underline;text-underline-offset:4px}
.ke-sv-later li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 16px;padding:14px 0;border-top:1px solid rgb(var(--ke-fg-rgb) / .14)}
.ke-sv-later strong{color:var(--ke-ink-strong)}
@media (max-width:700px){
  .ke-sv-shop{gap:10px}.ke-sv-shop img{border-radius:14px}.ke-sv-shop strong{font-size:14.5px}
  .ke-sv-help{grid-template-columns:1fr;gap:22px}
  .ke-sv-help li{display:grid;grid-template-columns:112px 1fr;gap:16px;align-items:start}
  .ke-sv-help img{aspect-ratio:1;border-radius:16px}
  .ke-sv-help h3{margin:0;font-size:18.5px}.ke-sv-help p{font-size:15px;margin:4px 0 6px}
}
`
