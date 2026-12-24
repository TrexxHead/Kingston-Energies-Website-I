import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import type { ShopProduct } from '@/lib/catalog'
import { REAL_REVIEW } from '@/lib/reviews'

/** The newest reviews from signed-in customers, in their words. None yet, nothing shown. */
export default async function Reviews({ products }: { products: ShopProduct[] }) {
  const rows = await prisma.review.findMany({ where: REAL_REVIEW, orderBy: { createdAt: 'desc' }, take: 12 }).catch(() => [])
  const shown = rows.flatMap((r) => {
    const product = products.find((p) => p.id === r.productId)
    return product ? [{ ...r, product }] : []
  }).slice(0, 3)
  if (!shown.length) return null
  return (
    <section className="kh-sec" aria-labelledby="reviews-title">
      <div className="kh-wrap">
        <h2 id="reviews-title" className="kh-h2">From customers</h2>
        <ul className="kh-reviews">
          {shown.map((r) => (
            <li key={r.id}>
              <span>{r.body}</span>
              <span style={{ fontSize: 14 }}>
                <strong>{r.author}</strong>, {r.rating} out of 5 for the <Link href={`/product/${r.productId}`}>{r.product.name}</Link>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
