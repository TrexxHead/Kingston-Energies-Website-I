import Link from 'next/link'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/authOptions'
import { prisma } from '@/lib/prisma'
import { fmt, specText } from '@/lib/catalog'
import { getShopProducts } from '@/lib/products'
import { loyaltyPoints } from '@/lib/loyalty'
import { countsTowardCustomerHistory } from '@/lib/customerHistory'
import { recommendProductsForNeed, customerNeedLabel, NEED_PITCH, type CustomerNeed } from '@/lib/crm'
import { ArrowRight } from 'lucide-react'
import Topbar from './_components/Topbar'
import RecentlyViewed from './_components/RecentlyViewed'
import WarrantyTracker from './_components/WarrantyTracker'
import PasskeyPrompt from './_components/PasskeyPrompt'
import StartHere, { type Step } from './_components/StartHere'
import ProductImage from '@/components/shop/ProductImage'
import { hubScreen, hubCard, hubH3, hubEyebrow } from './_components/ui'

const PROGRESS: Record<string, { label: string; pct: number }> = {
  PENDING: { label: 'Confirmed', pct: 25 },
  PACKED: { label: 'Packed', pct: 55 },
  OUT: { label: 'Out for delivery', pct: 80 },
  DONE: { label: 'Delivered', pct: 100 },
  CANCELLED: { label: 'Cancelled', pct: 0 },
}

// Shown until we know what the customer needs.
const RECOMMENDED_IDS = ['pb20', 'acpo', 'st300']

async function loadHubUser(id: string) {
  try {
    return await prisma.user.findUnique({
      where: { id },
      include: {
        orders: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        _count: { select: { reviews: true, registeredUnits: true } },
      },
    })
  } catch {
    return null
  }
}

export default async function HubPage() {
  const session = await getServerSession(authOptions)

  const uid = session?.user?.id
  const [user, liveProducts, addresses, homes] = await Promise.all([
    session?.user?.id ? loadHubUser(session.user.id) : Promise.resolve(null),
    getShopProducts(),
    // Counted apart from the account, so a slow or missing table can't blank the page. null = not known.
    uid ? prisma.address.count({ where: { userId: uid } }).catch(() => null) : null,
    uid ? prisma.energyProperty.count({ where: { userId: uid } }).catch(() => null) : null,
  ])

  const orders = user?.orders ?? []
  const purchasedOrders = orders.filter((o) => o.status !== 'CANCELLED' && countsTowardCustomerHistory(o))
  const itemsPurchased = purchasedOrders.reduce((sum, o) => sum + o.items.reduce((n, i) => n + i.qty, 0), 0)
  const activeOrders = orders.filter((o) => o.status !== 'DONE' && o.status !== 'CANCELLED')
  const completed = orders.filter((o) => o.status === 'DONE').length
  const totalSpent = purchasedOrders.reduce((sum, o) => sum + o.total, 0)
  const points = loyaltyPoints({ totalSpent, reviewCount: user?._count?.reviews ?? 0, deviceRegistrations: user?._count?.registeredUnits ?? 0 })
  const firstName = user?.name?.split(' ')[0] ?? 'there'
  const customerSince = user
    ? new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
    : 'N/A'

  const all: (Step & { known: boolean })[] = [
    { known: addresses !== null, done: !!addresses, title: 'Save your address', body: 'Checkout fills itself in.', href: '/hub/addresses' },
    { known: !!user, done: !!user?._count?.registeredUnits, title: 'Register something you bought', body: 'Keeps its serial number and purchase date for the warranty.', href: '/hub/devices' },
    { known: homes !== null, done: !!homes, title: 'Add your home', body: 'What you run and what the light bill says, used by every energy tool.', href: '/my-energy' },
  ]
  const steps = all.filter((s) => s.known)

  const stats: { label: string; value: string }[] = [
    { label: 'Products purchased', value: String(itemsPurchased) },
    { label: 'Orders completed', value: String(completed) },
    { label: 'Loyalty points', value: String(points) },
    { label: 'Customer since', value: customerSince },
  ]

  // IDIC "Customize": if we know the customer's primary need, tailor the picks
  // to it; otherwise fall back to the curated default set.
  const need = (user?.primaryNeed as CustomerNeed | null) ?? null
  const recommended = need
    ? recommendProductsForNeed(liveProducts, need, 3)
    : RECOMMENDED_IDS.map((id) => liveProducts.find((p) => p.id === id)).filter(Boolean)
  const active = activeOrders[0] ?? orders[0] ?? null
  const activeMeta = active ? PROGRESS[active.status] ?? PROGRESS.PENDING : null

  // Warranty tracker items — one per purchased line item from non-cancelled orders.
  const warrantyItems = purchasedOrders.flatMap((o) =>
    o.items.map((it) => ({ name: it.name, purchasedAt: new Date(o.createdAt), orderNo: o.orderNo })),
  ).slice(0, 8)

  return (
    <>
      <Topbar title={`Hello, ${firstName}`} subtitle="Orders, devices and your home’s energy" />
      <div className="ke-screen" style={hubScreen}>
        <PasskeyPrompt />
        <StartHere steps={steps} />
        {/* Totals mean something once there has been an order. */}
        {orders.length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 22 }} className="hub-stat-grid">
          {stats.map((s) => (
            <div key={s.label} style={{ ...hubCard, padding: 16 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 22, letterSpacing: '-.01em' }}>{s.value}</div>
              <div style={{ ...hubEyebrow, marginTop: 6 }}>{s.label}</div>
            </div>
          ))}
        </div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', gap: 16 }} className="hub-two-col">
          {/* Recommended */}
          <div style={hubCard}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: need ? 6 : 16 }}>
              <h3 style={{ ...hubH3, margin: 0 }}>{need ? 'Picked for what you told us' : 'A good place to start'}</h3>
              {need && <span style={{ ...hubEyebrow, color: 'var(--color-primary-strong)' }}>{customerNeedLabel(need)}</span>}
            </div>
            {need && (
              <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: '0 0 14px' }}>
                {NEED_PITCH[need]}{' '}
                <Link href="/hub/profile" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>
                  Change
                </Link>
              </p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recommended.map((p) => (
                <Link
                  key={p!.id}
                  href={`/product/${p!.id}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, border: '1px solid var(--color-border)', borderRadius: 14, color: 'var(--color-text)', textDecoration: 'none' }}
                >
                  <span style={{ position: 'relative', width: 72, height: 72, borderRadius: 12, overflow: 'hidden', flexShrink: 0 }}><ProductImage src={p!.image} alt="" cat={p!.cat} sizes="72px" iconSize={26} /></span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15.5 }}>{p!.name}</span>
                    <span style={{ display: 'block', fontSize: 13.5, color: 'var(--color-text-muted)', margin: '2px 0 4px' }}>{specText(p!.spec)}</span>
                    <strong style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 15.5 }}>{fmt(p!.price)}</strong>
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Active order */}
          <div style={hubCard}>
            <h3 style={hubH3}>Active order</h3>
            {active && activeMeta ? (
              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 14,
                  padding: 18,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '.1em' }}>{active.orderNo}</span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-primary-strong)' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--ke-green-500)' }} />
                    {activeMeta.label.toUpperCase()}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 6px' }}>
                  <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Delivery progress</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13 }}>{activeMeta.pct}%</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: 'var(--color-border)', overflow: 'hidden' }}>
                  <div style={{ width: `${activeMeta.pct}%`, height: '100%', background: 'var(--gradient-brand)' }} />
                </div>
                <Link
                  href="/track"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    marginTop: 16,
                    height: 44,
                    borderRadius: 999,
                    background: 'var(--color-primary)',
                    color: 'var(--color-primary-contrast)',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 600,
                    fontSize: 14,
                    textDecoration: 'none',
                  }}
                >
                  Track order <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <div style={{ padding: '20px 0', textAlign: 'center' }}>
                <p style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, margin: '0 0 6px' }}>No active orders</p>
                <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '0 0 16px' }}>
                  Your next order&apos;s delivery progress will show here.
                </p>
                <Link href="/shop" style={{ fontSize: 14.5, fontWeight: 600, textDecoration: 'underline', color: 'var(--color-primary-strong)' }}>
                  Browse the shop
                </Link>
              </div>
            )}
          </div>
        </div>

        <WarrantyTracker items={warrantyItems} />
        <RecentlyViewed />
      </div>
    </>
  )
}
