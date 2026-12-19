import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import { buildBreadcrumbs } from '@/lib/structuredData'
import Finder from './Finder'
import { getShopProducts } from '@/lib/products'

export const revalidate = 60

export const metadata = {
  title: 'Find my power: Kingston Energies',
  description: 'A few quick questions matched to what we actually stock — with an honest answer when nothing fits.',
}

const breadcrumbs = buildBreadcrumbs([{ name: 'Home', path: '/' }, { name: 'Find my power' }])

export default async function FindMyPowerPage() {
  const products = await getShopProducts().catch(() => [])
  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <JsonLd data={breadcrumbs} />
      <Navbar />
      <main style={{ paddingTop: 64 }}>
        <Finder products={products} />
      </main>
      <Footer />
    </div>
  )
}
