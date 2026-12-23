import Link from 'next/link'
import { getMarketing } from '@/lib/marketing'

/** Admin's flash sale and notices (Marketing → Homepage), said once and quietly. Nothing active, nothing shown. */
export default async function Promos() {
  const m = await getMarketing()
  const banners = m.banners.filter((b) => b.active && b.text.trim())
  const flash = m.flash.enabled && m.flash.headline.trim() ? m.flash : null
  if (!flash && banners.length === 0) return null
  return (
    <section className="kh-promos" aria-label="Offers and notices">
      <div className="kh-wrap">
        {flash && (
          <Link href={flash.href || '/shop'} className="kh-flash">
            <strong>{flash.headline}</strong>
            {flash.subtext && <span>{flash.subtext}</span>}
          </Link>
        )}
        {banners.length > 0 && <ul>{banners.map((b) => <li key={b.text}>{b.text}</li>)}</ul>}
      </div>
    </section>
  )
}
