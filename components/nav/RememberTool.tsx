'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { RECENT_KEY, readRecent, rememberTool } from '@/lib/tools/recent'

/** Notes which tool was opened, on this device only, so /tools can offer it first next time. */
export default function RememberTool() {
  const path = usePathname()
  useEffect(() => {
    try {
      const had = readRecent(localStorage.getItem(RECENT_KEY))
      const next = rememberTool(had, path)
      if (next !== had) localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      /* storage off */
    }
  }, [path])
  return null
}
