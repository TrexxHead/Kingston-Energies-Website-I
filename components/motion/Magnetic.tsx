'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { reducedMotion, springStep } from './reduced'

/**
 * Leans its child toward a nearby mouse; anything inside marked
 * `ke-mag-label` trails a little further behind. Mouse only: touch, keyboard
 * and reduced-motion visitors get a plain button. For the one main action on a page.
 */
export default function Magnetic({ children, reach = 70, pull = 0.28 }: { children: ReactNode; reach?: number; pull?: number }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || reducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let raf = 0
    let last = 0
    const s = { tx: 0, ty: 0, x: 0, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, lvx: 0, lvy: 0 }
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016)
      last = now
      ;[s.x, s.vx] = springStep(s.x, s.vx, s.tx, 220, 20, dt)
      ;[s.y, s.vy] = springStep(s.y, s.vy, s.ty, 220, 20, dt)
      // The label chases the button with a looser spring, so it lags.
      ;[s.lx, s.lvx] = springStep(s.lx, s.lvx, s.tx * 0.45, 110, 13, dt)
      ;[s.ly, s.lvy] = springStep(s.ly, s.lvy, s.ty * 0.45, 110, 13, dt)
      el.style.setProperty('--mx', `${s.x.toFixed(2)}px`)
      el.style.setProperty('--my', `${s.y.toFixed(2)}px`)
      el.style.setProperty('--lx', `${s.lx.toFixed(2)}px`)
      el.style.setProperty('--ly', `${s.ly.toFixed(2)}px`)
      const rest = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) + Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(s.lvx) + Math.abs(s.lvy) < 0.08
      raf = rest ? 0 : requestAnimationFrame(tick)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = el.getBoundingClientRect()
      const cx = r.left + r.width / 2 - s.x
      const cy = r.top + r.height / 2 - s.y
      const dx = e.clientX - cx
      const dy = e.clientY - cy
      // Distance outside the button's own box, 0 when over it.
      const out = Math.hypot(Math.max(0, Math.abs(dx) - r.width / 2), Math.max(0, Math.abs(dy) - r.height / 2))
      const k = out >= reach ? 0 : (1 - out / reach) * pull
      const nx = Math.max(-14, Math.min(14, dx * k))
      const ny = Math.max(-10, Math.min(10, dy * k))
      if (nx === s.tx && ny === s.ty) return
      s.tx = nx
      s.ty = ny
      if (!raf) {
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      cancelAnimationFrame(raf)
    }
  }, [reach, pull])

  return <span ref={ref} className="ke-mag">{children}</span>
}
