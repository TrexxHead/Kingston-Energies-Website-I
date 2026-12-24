import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import NightHero from '@/components/home/NightHero'
import KeepOn from '@/components/home/KeepOn'
import Promos from '@/components/home/Promos'
import Shelf from '@/components/home/Shelf'
import Paths from '@/components/home/Paths'
import Reviews from '@/components/home/Reviews'
import AtTheTable from '@/components/home/AtTheTable'
import { getShopProducts } from '@/lib/products'
import '@/components/home/home.css'

// Re-render at most every 2 minutes so prices, stock and reviews stay current
// without making the homepage fully dynamic.
export const revalidate = 120

export default async function Home() {
  const products = await getShopProducts()
  return (
    <div style={{ fontFamily: 'var(--font-body)' }}>
      <Navbar />
      <main>
        <NightHero />
        <KeepOn products={products.filter((p) => p.cat === 'powerbanks' || p.cat === 'stations')} />
        <div className="kh-day">
          <Promos />
          <Shelf products={products} />
          <Paths />
          <Reviews products={products} />
          <AtTheTable />
        </div>
      </main>
      <Footer />
    </div>
  )
}
