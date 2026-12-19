'use client'

import { Search as SearchIcon } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { ChevronLeft, ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/cart/CartContext'
import ProfileNav from '@/components/ProfileNav'
import NavMenu from '@/components/nav/EnergyMenu'
import { TOOL_GROUPS, SOLUTION_GROUPS, LEARN_GROUPS } from '@/components/nav/energyNav'
import MobileMenu from '@/components/nav/MobileMenu'

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const { count } = useCart()
  const { status } = useSession()
  const isHome = pathname === '/'
  const navSolid = !isHome || scrolled

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav
      // Over the home page's dark hero the bar is see-through, so it keeps the dark look (audit §23.3).
      data-ke-mode={navSolid ? undefined : 'dark'}
      style={{
        position: 'fixed',
        top: 'var(--ke-ann-h, 0px)',
        left: 0,
        right: 0,
        zIndex: 50,
        background: navSolid ? 'rgb(var(--ke-bg-rgb) / .86)' : 'transparent',
        backdropFilter: navSolid ? 'blur(16px)' : 'none',
        WebkitBackdropFilter: navSolid ? 'blur(16px)' : 'none',
        borderBottom: navSolid ? '1px solid rgb(var(--ke-fg-rgb) / .08)' : '1px solid transparent',
        transition: 'background .3s ease, border-color .3s ease',
      }}
    >
      <div
        className="ke-nav-inner"
        style={{
          maxWidth: 1240,
          margin: '0 auto',
          padding: '0 32px',
          height: 64,
          display: 'flex',
          alignItems: 'center',
          gap: 36,
        }}
      >
        {!isHome && (
          <button
            type="button"
            onClick={() => router.back()}
            className="ke-nav-back"
            aria-label="Go back"
            style={{
              width: 40,
              height: 40,
              borderRadius: 999,
              border: '1px solid rgb(var(--ke-fg-rgb) / .16)',
              background: 'transparent',
              color: 'var(--ke-ink-strong)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flex: 'none',
              marginRight: -18,
            }}
          >
            <ChevronLeft size={18} />
          </button>
        )}

        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Image src="/images/logo-mark.png" alt="Kingston Energies" width={26} height={26} style={{ objectFit: 'contain' }} />
          <span
            className="ke-nav-word"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: 14,
              letterSpacing: '.22em',
              color: 'var(--ke-ink-strong)',
              whiteSpace: 'nowrap',
            }}
          >
            KINGSTON ENERGIES
          </span>
        </Link>

        <div className="kad-hide-sm" style={{ display: 'flex', gap: 22, marginLeft: 12, whiteSpace: 'nowrap', alignItems: 'center' }}>
          <Link href="/shop" style={{ fontSize: 13.5, color: 'rgb(var(--ke-text-rgb) / .72)' }}>
            Shop
          </Link>
          <NavMenu label="Energy Tools" groups={TOOL_GROUPS} />
          <NavMenu label="Solutions" groups={SOLUTION_GROUPS} />
          <NavMenu label="Learn" groups={LEARN_GROUPS} wide={false} />
          <Link href="/about" style={{ fontSize: 13.5, color: 'rgb(var(--ke-text-rgb) / .72)' }}>
            About
          </Link>
          <Link href="/my-energy" style={{ fontSize: 13.5, color: 'rgb(var(--ke-text-rgb) / .72)' }}>
            My Energy
          </Link>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 22 }}>
          <MobileMenu />
          <Link href="/shop?search=1" aria-label="Search products" className="kad-hide-sm" style={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: 999, border: '1px solid rgb(var(--ke-fg-rgb) / .16)', color: 'var(--ke-ink-strong)' }}>
            <SearchIcon size={17} aria-hidden />
          </Link>
          <a
            href="tel:+18763389958"
            className="kad-hide-sm kad-hide-md"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              letterSpacing: '.08em',
              color: 'rgb(var(--ke-text-rgb) / max(.6, var(--ke-text-min-a)))',
              whiteSpace: 'nowrap',
            }}
          >
            876-338-9958
          </a>

          <Link
            href="/shop"
            className="ke-nav-cta"
            style={{
              height: 36,
              display: 'flex',
              alignItems: 'center',
              padding: '0 16px',
              borderRadius: 999,
              background: 'var(--color-primary)',
              color: 'var(--color-primary-contrast)',
              fontFamily: 'var(--font-display)',
              fontWeight: 600,
              fontSize: 12.5,
              whiteSpace: 'nowrap',
            }}
          >
            Get yours
          </Link>

          <Link
            href="/cart"
            aria-label="Open cart"
            style={{
              position: 'relative',
              width: 40,
              height: 40,
              borderRadius: 999,
              border: '1px solid rgb(var(--ke-fg-rgb) / .16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ke-ink-strong)',
              flex: 'none',
            }}
          >
            <ShoppingBag size={15} />
            {count > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -5,
                  right: -5,
                  minWidth: 16,
                  height: 16,
                  borderRadius: 999,
                  background: 'var(--ke-green-400)',
                  color: '#0d1714',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 4px',
                }}
              >
                {count}
              </span>
            )}
          </Link>

          {status !== 'authenticated' ? (
            <Link href="/login" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 12.5, color: 'var(--ke-ink-strong)', whiteSpace: 'nowrap' }}>
              Sign in
            </Link>
          ) : (
            <ProfileNav />
          )}
        </div>
      </div>
    </nav>
  )
}
