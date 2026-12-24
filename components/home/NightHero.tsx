'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import Magnetic from '@/components/motion/Magnetic'
import SquashSwitch from '@/components/motion/SquashSwitch'

/**
 * The homepage opens on one street at night with a switch for its power.
 * Turn it off and the neighbours go dark while one house stays lit: the whole
 * business in one gesture. It cuts the power once by itself, then it is the
 * visitor's. An illustration, labelled as one; not live grid data.
 */
export default function NightHero() {
  const [on, setOn] = useState(true)
  const touched = useRef(false)

  useEffect(() => {
    const t = setTimeout(() => !touched.current && setOn(false), 1500)
    return () => clearTimeout(t)
  }, [])

  return (
    <section className="kh-hero" data-ke-mode="dark" data-out={!on || undefined} aria-labelledby="kh-title">
      <div className="kh-street" aria-hidden>
        <Image src="/images/energy/grid-on.webp" alt="" fill priority sizes="100vw" quality={78} />
        <Image src="/images/energy/outage.webp" alt="" fill sizes="100vw" quality={78} className="kh-out" />
      </div>
      <div className="kh-hero-in">
        <h1 id="kh-title">
          Light gone?
          <br />
          Not here.
        </h1>
        <p>Power banks, backup batteries and solar, chosen for how Jamaica actually lives with JPS.</p>
        <div className="kh-cta">
          <Magnetic>
            <a href="#keep-on" className="kh-btn">
              <span className="ke-mag-label">What would keep me on?</span>
            </a>
          </Magnetic>
          <Link href="/shop" className="kh-btn is-quiet">Go to the shop</Link>
        </div>
        <p className="kh-proof">Delivered to every parish. Faulty within 14 days? We replace or refund it.</p>
      </div>
      <div className="kh-grid">
        <SquashSwitch
          checked={on}
          onChange={(v) => {
            touched.current = true
            setOn(v)
          }}
          labelledBy="kh-switch"
          size={38}
          testId="home-grid-switch"
        />
        <span>
          <strong id="kh-switch">Power on the street</strong>
          <small>{on ? 'On. Every house has light.' : 'Out. The house with a battery stays lit.'}</small>
        </span>
      </div>
    </section>
  )
}
