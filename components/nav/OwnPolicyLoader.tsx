'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { needsFullLoad } from '@/lib/ownPolicy'

// Read once, before any in-app navigation: the page whose security policy is in force.
const loadedPath = typeof window === 'undefined' ? '' : window.location.pathname

/** Opens the map pages with a real page load, so their own security policy applies (lib/ownPolicy.ts). */
export default function OwnPolicyLoader() {
  const pathname = usePathname()

  // Links: go straight there instead of through the in-app router.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a')
      if (!a?.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const to = new URL(a.href)
      if (to.origin !== window.location.origin || !needsFullLoad(to.pathname, loadedPath)) return
      e.preventDefault() // next/link leaves a prevented click alone
      window.location.assign(to.href)
    }
    window.addEventListener('click', onClick, true)
    return () => window.removeEventListener('click', onClick, true)
  }, [])

  // Everything else (search, back button, redirects): load the page again once it's reached.
  useEffect(() => {
    if (needsFullLoad(pathname, loadedPath) && window.location.pathname.startsWith(pathname)) window.location.reload()
  }, [pathname])

  return null
}
