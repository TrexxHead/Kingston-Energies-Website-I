'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import ShopStrip from './ShopStrip'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'

export default function CommerceShell({ children, dark = false, footerCta = true }: { children: ReactNode; dark?: boolean; footerCta?: boolean }) {
  const path = usePathname()
  return (
    <div style={{ fontFamily: 'var(--font-body)', background: dark ? 'var(--ke-dark-bg)' : 'var(--color-page)', minHeight: '100vh' }}>
      <Navbar />
      <main style={{ paddingTop: 'calc(64px + var(--ke-ann-h, 0px))', color: dark ? 'var(--ke-dark-text)' : 'var(--color-text)' }} className="ke-screen">
        {/^\/(shop|product)(\/|$)/.test(path) && <ShopStrip current={path} />}
        {children}
      </main>
      <Footer showCta={footerCta} />
    </div>
  )
}
