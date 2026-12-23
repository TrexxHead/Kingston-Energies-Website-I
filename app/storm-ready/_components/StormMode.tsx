'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CloudLightning, Phone, ExternalLink } from 'lucide-react'
import { OFFICIAL } from '@/lib/storm/guidance'
import SquashSwitch from '@/components/motion/SquashSwitch'

/**
 * Storm mode (audit §18.4): a simplified, battery- and data-light version
 * of the page for use during an emergency — larger controls, no
 * animation, high contrast on a black screen, no maps or heavy media, and
 * the official warning links, emergency numbers and saved plans first.
 * Remembered in this browser; ?storm=1 turns it on from a link.
 */

const KEY = 'ke-storm-mode-v1'
const Ctx = createContext(false)
export const useStormMode = () => useContext(Ctx)

export default function StormModeShell({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let stored: string | null = null
    try {
      stored = localStorage.getItem(KEY)
    } catch {
      /* storage off */
    }
    const q = new URLSearchParams(window.location.search).get('storm')
    setOn(q === '1' || (q !== '0' && stored === '1'))
  }, [])
  const toggle = () => {
    const next = !on
    setOn(next)
    try {
      localStorage.setItem(KEY, next ? '1' : '0')
    } catch {
      /* storage off */
    }
    // In storm mode, also make sure the page itself is kept for offline use.
    if (next && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    window.scrollTo({ top: 0 })
  }

  return (
    <Ctx.Provider value={on}>
      <div className={on ? 'ke-storm-mode' : undefined} data-storm-mode={on ? 'on' : 'off'}>
        <div className="ke-sm-bar">
          <SquashSwitch checked={on} onChange={toggle} labelledBy="sm-switch" size={32} testId="storm-mode-toggle" />
          <span id="sm-switch" className="ke-sm-toggle">
            <CloudLightning size={18} aria-hidden /> Storm mode
          </span>
          {!on && <span className="ke-sm-hint">Simpler, larger and lighter on battery and data for use during an outage.</span>}
        </div>
        {on && (
          <section className="ke-sm-panel" aria-labelledby="sm-title" data-testid="storm-mode-panel">
            <h2 id="sm-title">Official warnings and help</h2>
            <ul className="ke-sm-links">
              {OFFICIAL.map((o) => (
                <li key={o.href}>
                  <a href={o.href} target="_blank" rel="noopener noreferrer">
                    {o.label} <ExternalLink size={14} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
            <div className="ke-sm-call">
              <a href="tel:119">
                <Phone size={18} aria-hidden /> Police 119
              </a>
              <a href="tel:110">
                <Phone size={18} aria-hidden /> Fire &amp; ambulance 110
              </a>
            </div>
            <p className="ke-sm-saved">
              Your saved plans: <a href="#storm-pack">offline pack</a> · <a href="#backup-runtime">backup plan</a> · <a href="#cl-title">checklist</a> · <Link href="/hub/storm-prep/family-plan">family plan</Link>
            </p>
            <p className="ke-sm-note">Storm mode hides maps and animation and uses a black screen to save battery and data. Saved information is marked with when it was saved — it isn’t live.</p>
          </section>
        )}
        {children}
      </div>
    </Ctx.Provider>
  )
}
