'use client'

import { useEffect, useRef } from 'react'

const ON = '[aria-selected="true"],[aria-pressed="true"],[aria-checked="true"],[aria-current="true"]'

/**
 * Drop inside any row of tabs or segments: one pill slides between the
 * selected items, leading edge first, trailing edge catching up (motion.css).
 * It reads the row's own aria state, so the row keeps its existing buttons,
 * keyboard handling and semantics. Rows that wrap work too.
 */
export default function Glide({ bg = 'var(--ke-green-400)', border = 'transparent', radius = 999 }: { bg?: string; border?: string; radius?: number }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const pill = ref.current
    const row = pill?.parentElement
    if (!pill || !row) return
    let prevLeft: number | null = null
    let prevTop = 0
    const place = (animate: boolean) => {
      const on = row.querySelector<HTMLElement>(ON)
      if (!on || !on.offsetWidth) {
        pill.style.opacity = '0'
        prevLeft = null
        return
      }
      const r = row.getBoundingClientRect()
      const a = on.getBoundingClientRect()
      const left = a.left - r.left - row.clientLeft + row.scrollLeft
      const top = a.top - r.top - row.clientTop + row.scrollTop
      pill.dataset.dir = !animate || prevLeft == null ? 'none' : left === prevLeft && top === prevTop ? pill.dataset.dir ?? 'none' : left >= prevLeft ? 'right' : 'left'
      pill.style.left = `${left}px`
      pill.style.right = `${row.clientWidth - left - a.width}px`
      pill.style.top = `${top}px`
      pill.style.height = `${a.height}px`
      pill.style.opacity = '1'
      prevLeft = left
      prevTop = top
    }
    place(false)
    row.dataset.glide = 'on'
    const mo = new MutationObserver(() => place(true))
    mo.observe(row, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'aria-checked', 'aria-current'] })
    const ro = new ResizeObserver(() => place(false))
    ro.observe(row)
    return () => {
      mo.disconnect()
      ro.disconnect()
      delete row.dataset.glide
    }
  }, [])

  return <span ref={ref} className="ke-glide" aria-hidden style={{ background: bg, borderColor: border, borderRadius: radius, opacity: 0 }} />
}
