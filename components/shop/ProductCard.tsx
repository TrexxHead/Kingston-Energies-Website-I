'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Scale, Star } from 'lucide-react'
import type { ShopProduct } from '@/lib/catalog'
import { fmt, specText } from '@/lib/catalog'
import { useCart } from '@/components/cart/CartContext'
import { useToast } from '@/components/cart/ToastContext'
import { analytics } from '@/lib/analytics'
import ProductImage from './ProductImage'
import './product-card.css'
import LiquidHeart from '@/components/motion/LiquidHeart'

export default function ProductCard({
  product,
  initialSaved = false,
  onCompare,
}: {
  product: ShopProduct
  initialSaved?: boolean
  onCompare?: (product: ShopProduct) => void
}) {
  const router = useRouter()
  const { status } = useSession()
  const { addItem } = useCart()
  const { pushToast } = useToast()
  const soldOut = product.inStock === false
  const [saved, setSaved] = useState(initialSaved)
  const [savingFav, setSavingFav] = useState(false)

  const addToCart = () => {
    if (soldOut) return
    addItem({ name: product.name, price: product.price, spec: product.spec })
    analytics.trackAddToCart(product.id, product.name, 1, product.price)
    pushToast('check', 'Added to cart', product.name, { label: 'View cart', href: '/cart' })
  }

  const toggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (status !== 'authenticated') {
      pushToast('star', 'Sign in to save', 'Please sign in to save products')
      router.push('/login')
      return
    }
    if (savingFav) return
    setSavingFav(true)
    const prev = saved
    setSaved(!prev)
    try {
      const res = await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id }),
      })
      if (res.ok) {
        const { favorited } = await res.json()
        setSaved(favorited)
      } else setSaved(prev)
    } catch {
      setSaved(prev)
    } finally {
      setSavingFav(false)
    }
  }

  return (
    <article className="ke-pc">
      {/* Clicking the photo opens the product for mouse users; keyboard and screen-reader users get the name link,
          so the photo isn't a second control wrapped around the wishlist button (audit §23.5a, nested-interactive). */}
      <div className="ke-pc-photo" onClick={() => router.push(`/product/${product.id}`)}>
        <ProductImage src={product.image} alt={product.name} cat={product.cat} sizes="(max-width: 820px) 50vw, 25vw" iconSize={44} />
        <button type="button" className="ke-pc-heart" onClick={toggleSave} aria-pressed={saved} aria-label={`Save ${product.name}`}>
          <LiquidHeart on={saved} />
        </button>
        {soldOut && <span className="ke-pc-out">Sold out</span>}
      </div>
      <div className="ke-pc-body">
        <Link href={`/product/${product.id}`} className="ke-pc-name">{product.name}</Link>
        <p className="ke-pc-spec">{specText(product.spec)}</p>
        <Stars rating={product.rating} count={product.reviewCount} />
        <div className="ke-pc-price">
          {fmt(product.price)}
          {product.listPrice && product.listPrice > product.price && <s>{fmt(product.listPrice)}</s>}
        </div>
        <div className="ke-pc-acts">
          <button type="button" className="ke-pc-add" disabled={soldOut} onClick={addToCart} aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name} to cart`}>{soldOut ? 'Sold out' : 'Add to cart'}</button>
          {onCompare && (
            <button type="button" className="ke-pc-cmp" onClick={() => onCompare(product)} aria-label={`Compare ${product.name}`} title="Compare">
              <Scale size={17} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

function Stars({ rating, count }: { rating?: number; count?: number }) {
  if (!rating) return null
  const full = Math.round(rating)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
      <span style={{ display: 'inline-flex', gap: 1 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={13} fill={n <= full ? '#f7941e' : 'none'} color={n <= full ? '#f7941e' : 'var(--ke-gray-300,#cbd3cb)'} />
        ))}
      </span>
      <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>
        {rating.toFixed(1)}{count ? ` (${count})` : ''}
      </span>
    </div>
  )
}
