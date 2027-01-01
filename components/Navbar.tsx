'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/cart/CartContext'
import ProfileNav from '@/components/ProfileNav'
import NavMenu from '@/components/nav/EnergyMenu'
import { TOOL_GROUPS, SOLUTION_GROUPS, LEARN_GROUPS } from '@/components/nav/energyNav'
import MobileMenu from '@/components/nav/MobileMenu'
import NavSearch from '@/components/nav/NavSearch'

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const pathname = usePathname()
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
        background: navSolid ? 'rgb(var(--ke-bg-rgb) / .95)' : 'transparent',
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
          gap: 28,
        }}
      >
        <Link href="/" aria-label="Kingston Energies home" style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none' }}>
          <Image src="/images/logo-sun.png" alt="" width={34} height={34} style={{ objectFit: 'contain' }} />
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
            <span>KINGSTON</span> <span>ENERGIES</span>
          </span>
        </Link>

        <div className="ke-nav-links">
          <NavLink href="/shop" on={pathname.startsWith('/shop') || pathname.startsWith('/product')}>Shop</NavLink>
          <NavMenu label="Energy Tools" groups={TOOL_GROUPS} />
          <NavMenu label="Solutions" groups={SOLUTION_GROUPS} />
          <NavMenu label="Learn" groups={LEARN_GROUPS} wide={false} />
          <NavLink href="/about" on={pathname.startsWith('/about')}>About</NavLink>
          <NavLink href="/my-energy" on={pathname.startsWith('/my-energy')}>My Energy</NavLink>
        </div>

        <div className="ke-nav-actions" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          <NavSearch />
          <Link
            href="/cart"
            className="ke-nav-cart"
            aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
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
            <Link href="/login" className="ke-nav-signin" style={{ padding: '12px 6px', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--ke-ink-strong)', whiteSpace: 'nowrap' }}>
              Sign in
            </Link>
          ) : (
            <ProfileNav />
          )}
          <MobileMenu signedIn={status === 'authenticated'} />
        </div>
      </div>
    </nav>
  )
}

function NavLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return <Link href={href} className={`ke-nav-link${on ? ' is-active' : ''}`} aria-current={on ? 'page' : undefined}>{children}</Link>
}
