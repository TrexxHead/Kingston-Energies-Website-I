import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Reveal from '@/components/Reveal'
import Hero from '@/components/home/Hero'
import HeroPromos from '@/components/home/HeroPromos'
import Promos from '@/components/home/Promos'
import Story from '@/components/home/Story'
import ProductChapter from '@/components/home/ProductChapter'
import Lineup from '@/components/home/Lineup'
import Needs from '@/components/home/Needs'
import Stats from '@/components/home/Stats'
import Reviews from '@/components/home/Reviews'
import FaqTeaser from '@/components/home/FaqTeaser'
import { getShopProducts } from '@/lib/products'
import { lineupFloors } from '@/lib/productKind'

// Re-render at most every 2 minutes so newly submitted reviews surface and the
// featured strip reshuffles, without making the marketing homepage fully dynamic.
export const revalidate = 120

// Groupings for the "lineup" category cards — chargers & cables are shown
// together (matching the card's own copy), even though they're two separate
// catalog categories.
const LINEUP_GROUPS: Record<string, string[]> = {
  powerbanks: ['powerbanks'],
  chargers: ['chargers', 'components'],
  accessories: ['accessories'],
  stations: ['stations'],
}

export default async function Home() {
  const products = await getShopProducts()
  const flagship = products.find((p) => p.id === 'pb10')

  // Lowest in-stock price per card, counting only products that really are
  // that kind of thing (a mis-filed cable can't set the power-bank floor).
  const minPriceByGroup = lineupFloors(products, LINEUP_GROUPS)
  const stationsFeatured = products.find((p) => p.id === 'st300')

  return (
    <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ke-dark-text)', background: 'var(--ke-dark-bg)', minHeight: '100vh' }}>
      <Navbar />
      <main>
        <div style={{ position: 'relative' }}>
          <Hero />
          <HeroPromos />
        </div>
        <Needs />
        <Promos />
        <Reveal><Story /></Reveal>
        <Reveal>
          <ProductChapter price={flagship?.price ?? 5500} inStock={flagship?.inStock ?? true} productId={flagship?.id ?? 'pb10'} cap={flagship?.cap} ports={flagship?.ports} warranty={flagship?.warranty} variants={flagship?.variants} />
        </Reveal>
        <Reveal>
          <Lineup
            minPrices={minPriceByGroup}
            powerbanksImage={flagship?.image ?? null}
            stationsImage={stationsFeatured?.image ?? null}
          />
        </Reveal>
        <Reveal><Stats /></Reveal>
        <Reveal><Reviews /></Reveal>
        <Reveal><FaqTeaser /></Reveal>
      </main>
      <Footer />
    </div>
  )
}
