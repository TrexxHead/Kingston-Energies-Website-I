'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { reducedMotion } from './reduced'

const HOLD_MS = 900
/** A second press only counts after this, so a double-tap can't delete anything. */
const ARM_AFTER = 500
const ARM_FOR = 5000

/**
 * Hold to confirm: the button fills while held and drains if released early.
 * Anyone who can't hold (switch control, screen reader, tremor) can press once,
 * read "Press again to confirm", and press again.
 */
export default function HoldButton({ children, onConfirm, confirmText = 'Press again to confirm', disabled, ariaLabel, className = '', style, testId }: {
  children: ReactNode
  onConfirm: () => void
  confirmText?: string
  disabled?: boolean
  ariaLabel?: string
  className?: string
  style?: CSSProperties
  testId?: string
}) {
  const fill = useRef<HTMLSpanElement>(null)
  const raf = useRef(0)
  const p = useRef(0)
  const holding = useRef(false)
  const fired = useRef(false)
  const armedAt = useRef(0)
  const [armed, setArmed] = useState(false)
  const hint = useId()

  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), ARM_FOR)
    return () => clearTimeout(t)
  }, [armed])

  const paint = () => {
    if (fill.current) fill.current.style.transform = `scaleX(${p.current})`
  }

  function confirm() {
    fired.current = true
    holding.current = false
    armedAt.current = 0
    setArmed(false)
    navigator.vibrate?.(12)
    onConfirm()
  }

  function run() {
    cancelAnimationFrame(raf.current)
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      // Fills steadily, drains about three times faster.
      p.current = Math.min(1, Math.max(0, p.current + (holding.current ? dt / HOLD_MS : -dt / (HOLD_MS / 3))))
      paint()
      if (holding.current && p.current >= 1) {
        confirm()
        raf.current = requestAnimationFrame(step)
        return
      }
      if (holding.current || p.current > 0) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }

  const start = () => {
    if (disabled || holding.current) return
    fired.current = false
    holding.current = true
    run()
  }
  const stop = () => {
    holding.current = false
  }

  // Fires after every press, held or not, and for assistive tech that only sends a click.
  const click = () => {
    if (fired.current) {
      fired.current = false
      return
    }
    const now = performance.now()
    if (armedAt.current && now - armedAt.current > ARM_AFTER && now - armedAt.current < ARM_FOR) confirm(), (fired.current = false)
    else {
      if (!armedAt.current || now - armedAt.current >= ARM_FOR) armedAt.current = now
      setArmed(true)
    }
  }

  return (
    <button
      type="button"
      className={`ke-hold ${className}`}
      style={style}
      disabled={disabled}
      aria-label={armed ? undefined : ariaLabel}
      aria-describedby={hint}
      data-armed={armed || undefined}
      data-testid={testId}
      onPointerDown={(e) => e.button === 0 && start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && e.repeat) e.preventDefault()
        else if (e.key === ' ' || e.key === 'Enter') start()
      }}
      onKeyUp={stop}
      onBlur={stop}
      onClick={click}
      data-still={reducedMotion() || undefined}
      suppressHydrationWarning
    >
      <span ref={fill} className="ke-hold-fill" aria-hidden />
      <span className="ke-hold-label" aria-live="polite">{armed ? confirmText : children}</span>
      <span id={hint} hidden>Hold to confirm, or press twice.</span>
    </button>
  )
}
