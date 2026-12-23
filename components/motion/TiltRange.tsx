'use client'

import { useEffect, useRef, type InputHTMLAttributes } from 'react'
import { reducedMotion, springStep } from './reduced'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max'> & {
  value: number
  min: number
  max: number
  /** Text in the bubble, e.g. (v) => `${v} hours`. Also read out by screen readers. */
  format: (v: number) => string
}

/** Range slider whose value bubble leans with the speed of the drag and swings back upright. */
export default function TiltRange({ value, min, max, format, className = '', ...rest }: Props) {
  const tip = useRef<HTMLOutputElement>(null)
  const wrap = useRef<HTMLSpanElement>(null)
  const s = useRef({ a: 0, v: 0, target: 0, raf: 0, last: 0, prev: 0, prevT: 0 })
  const p = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0

  useEffect(() => {
    const st = s.current
    return () => cancelAnimationFrame(st.raf)
  }, [])

  useEffect(() => {
    const st = s.current
    const now = performance.now()
    const w = wrap.current?.offsetWidth ?? 0
    const speed = st.prevT ? ((p - st.prev) * w) / Math.max(8, now - st.prevT) : 0 // px per ms
    st.prev = p
    st.prevT = now
    if (!w || !speed || reducedMotion()) return
    st.target = Math.max(-26, Math.min(26, -speed * 22))
    if (st.raf) return
    st.last = now
    const tick = (t: number) => {
      const dt = Math.min(0.032, (t - st.last) / 1000 || 0.016)
      st.last = t
      if (t - st.prevT > 60) st.target = 0 // the hand has stopped
      ;[st.a, st.v] = springStep(st.a, st.v, st.target, 260, 15, dt)
      if (tip.current) tip.current.style.setProperty('--tilt', `${st.a.toFixed(2)}deg`)
      const rest = !st.target && Math.abs(st.a) < 0.1 && Math.abs(st.v) < 1
      st.raf = rest ? 0 : requestAnimationFrame(tick)
    }
    st.raf = requestAnimationFrame(tick)
  }, [p])

  return (
    <span ref={wrap} className={`ke-tilt ${className}`} style={{ ['--p' as string]: p }}>
      <output ref={tip} className="ke-tilt-tip" aria-hidden>{format(value)}</output>
      <input type="range" {...rest} value={value} min={min} max={max} aria-valuetext={format(value)} />
    </span>
  )
}
