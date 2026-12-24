'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import SquashSwitch from '@/components/motion/SquashSwitch'
import AmbientVideo from './AmbientVideo'

/**
 * Battery-backup backdrop: the same street with the grid on, then in an
 * outage — the neighbours go dark, the home with a battery stays lit. Plays
 * once when the panel comes into view; the switch lets visitors flip it.
 * An illustration of what backup does, not live grid data.
 */
export default function OutageScene({ gridOn, outage, gridOnVideo, outageVideo }: { gridOn: string; outage: string; gridOnVideo?: string; outageVideo?: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [out, setOut] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    let t: ReturnType<typeof setTimeout> | undefined
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !touched) {
          t = setTimeout(() => setOut(true), 1400)
          obs.disconnect()
        }
      },
      { threshold: 0.5 },
    )
    obs.observe(el)
    return () => {
      obs.disconnect()
      if (t) clearTimeout(t)
    }
  }, [touched])

  return (
    <>
      <div ref={wrap} className="ke-bd in" aria-hidden>
        <div className="ke-en-layer">
          <Image src={gridOn} alt="" fill sizes="100vw" quality={78} className="ke-bd-img" style={{ objectFit: 'cover' }} />
          {gridOnVideo && <AmbientVideo src={gridOnVideo} poster={gridOn} />}
        </div>
        <div className={`ke-en-layer ke-en-out${out ? ' on' : ''}`}>
          <Image src={outage} alt="" fill sizes="100vw" quality={78} className="ke-bd-img" style={{ objectFit: 'cover' }} />
          {outageVideo && <AmbientVideo src={outageVideo} poster={outage} />}
        </div>
      </div>
      <div className={`ke-en-grid${out ? ' is-out' : ''}`}>
        <span id="en-grid-label">{out ? 'JPS is out. The battery is on' : 'JPS is on'}</span>
        <SquashSwitch checked={!out} labelledBy="en-grid-label" onChange={(on) => { setTouched(true); setOut(!on) }} size={28} />
      </div>
    </>
  )
}
