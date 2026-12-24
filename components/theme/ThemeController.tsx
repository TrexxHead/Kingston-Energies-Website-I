'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { applyTheme, readThemePref, THEME_EVENT, THEME_KEY } from '@/lib/theme'

/**
 * Keeps <html>'s colour-mode attributes in step after the first paint (the inline
 * script in app/layout.tsx covers that): on client-side navigation (coming back
 * from /admin, whose own toggle writes data-theme), when the choice changes in
 * another tab, and when the device switches light/dark under "Match my device".
 * Replaces the old StorefrontTheme, which pinned everything to light.
 */
export default function ThemeController() {
  const pathname = usePathname()

  useEffect(() => {
    applyTheme(readThemePref())
  }, [pathname])

  useEffect(() => {
    const again = () => applyTheme(readThemePref())
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) again()
    }
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null
    window.addEventListener('storage', onStorage)
    window.addEventListener(THEME_EVENT, again)
    mq?.addEventListener?.('change', again)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(THEME_EVENT, again)
      mq?.removeEventListener?.('change', again)
    }
  }, [])

  return null
}
