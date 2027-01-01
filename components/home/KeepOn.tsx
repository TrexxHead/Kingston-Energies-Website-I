'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Fan, Refrigerator, Router, Smartphone, Tablet, Tv, type LucideIcon } from 'lucide-react'
import { fmt, type ShopProduct } from '@/lib/catalog'
import { energyText, KEEP_ITEMS, planKeepOn, type KeepId } from '@/lib/home/keepOn'
import { connectorsOf } from '@/lib/shop/compat'
import TiltRange from '@/components/motion/TiltRange'
import ProductImage from '@/components/shop/ProductImage'

const ICON: Record<KeepId, LucideIcon> = { phone: Smartphone, tablet: Tablet, router: Router, fan: Fan, tv: Tv, fridge: Refrigerator }
const hoursText = (h: number) => (h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}`)

/** The homepage's one working tool: pick what matters, say how long, see what does it. */
export default function KeepOn({ products }: { products: ShopProduct[] }) {
  const [ids, setIds] = useState<KeepId[]>(['phone'])
  const [hours, setHours] = useState(8)
  const plan = useMemo(() => planKeepOn(ids, hours, products), [ids, hours, products])
  const toggle = (id: KeepId) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  return (
    <section id="keep-on" className="kh-keep" data-ke-mode="dark" aria-labelledby="keep-title">
      <div className="kh-wrap kh-keep-in">
        <div>
          <h2 id="keep-title">What has to stay on?</h2>
          <div className="kh-chips" role="group" aria-labelledby="keep-title">
            {KEEP_ITEMS.map((i) => {
              const Icon = ICON[i.id]
              return (
                <button key={i.id} type="button" aria-pressed={ids.includes(i.id)} onClick={() => toggle(i.id)}>
                  <Icon size={26} strokeWidth={1.6} aria-hidden />
                  {i.label}
                </button>
              )
            })}
          </div>
          <label htmlFor="keep-hours" className="kh-hours">And for how long?</label>
          <TiltRange id="keep-hours" value={hours} min={1} max={72} step={1} format={hoursText} onChange={(e) => setHours(Number(e.target.value))} />
        </div>

        <div className="kh-answer" aria-live="polite" data-testid="keep-answer">
          {!plan ? (
            <p className="kh-say">Pick at least one thing and we’ll work out what it takes.</p>
          ) : (
            <>
              <p className="kh-say">
                That takes about <b>{energyText(plan.needWh)}</b>
                {plan.watts > 0 && <> and <b>{plan.watts} W</b> at once</>}.
              </p>
              {plan.product ? (
                <Link href={`/product/${plan.product.id}`} className="kh-pick">
                  <span className="kh-pick-img">
                    <ProductImage src={plan.product.image} alt="" cat={plan.product.cat} sizes="104px" iconSize={28} />
                  </span>
                  <span>
                    <strong>{plan.product.name}</strong>
                    <span>{fmt(plan.product.price)}</span>
                    <span className="kh-bar" role="img" aria-label={`Uses about ${Math.max(1, Math.round(plan.share! * 100))}% of a full charge`}>
                      <i style={{ transform: `scaleX(${plan.share})` }} />
                    </span>
                    <small>Uses about {Math.max(1, Math.round(plan.share! * 100))}% of a full charge</small>
                  </span>
                </Link>
              ) : (
                <>
                  <p>
                    {plan.needsWall
                      ? products.some((p) => connectorsOf(p).includes('AC outlet'))
                        ? 'Nothing on our shelf is big enough for that. It needs a home battery. You can plan one here; we don’t install yet.'
                        : 'Nothing on our shelf runs that: it plugs into the wall, and everything we stock today charges by USB. It needs a home battery. You can plan one here; we don’t install yet.'
                      : 'No single product in stock covers that on one charge. Two would, or shorten the outage.'}
                  </p>
                  <div className="kh-cta">
                    {plan.needsWall ? <Link href="/solar/design" className="kh-btn">Plan a home battery</Link> : <Link href="/shop?category=powerbanks" className="kh-btn">See power banks</Link>}
                    <Link href="/storm-ready#backup-runtime" className="kh-btn is-quiet">Check one I own</Link>
                  </div>
                </>
              )}
              <small className="kh-fine">Typical wattages, a full charge a day for phones and tablets, and cautious battery losses. Your own labels give a better answer.</small>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
