import { useEffect, useRef, useState } from 'react'

const COVERABLE = 'input,select,textarea,button,a[href],summary,[role=radio],[role=slider]'
/** Map logos and terms must stay readable: Google, MapLibre, Apple, or the foot of a map we mark. */
const CREDITS = '.gm-style-cc,.gm-style a[href*="maps.google.com"],.maplibregl-ctrl-attrib,.mk-legal,[data-map-credits]'

/**
 * True while the floating button's resting place would sit on something people
 * need. Over a field or button it slides to the edge; over a map's credit line
 * it leaves altogether, until the page moves on. Checked when scrolling settles, not during.
 */
export function useTuck<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [tucked, setTucked] = useState<false | 'edge' | 'away'>(false)
  useEffect(() => {
    let timer = 0
    const check = () => {
      const el = ref.current
      if (!el || !el.offsetWidth) return
      const cs = getComputedStyle(el)
      const right = window.innerWidth - parseFloat(cs.right)
      const bottom = window.innerHeight - parseFloat(cs.bottom)
      const [w, h] = [el.offsetWidth, el.offsetHeight]
      const covers = [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.12], [0.5, 0.88]].some(([fx, fy]) =>
        document.elementsFromPoint(right - w * (1 - fx), bottom - h * (1 - fy)).some((e) => !el.contains(e) && !!e.closest(COVERABLE) && !e.closest('[data-jordyn]')),
      )
      const onCredits = [...document.querySelectorAll(CREDITS)].some((e) => {
        const r = e.getBoundingClientRect()
        const top = e.hasAttribute('data-map-credits') ? r.bottom - 28 : r.top
        return r.width > 0 && r.left < right && r.right > right - w && top < bottom && r.bottom > bottom - h
      })
      setTucked(onCredits ? 'away' : covers && 'edge')
    }
    const later = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(check, 160)
    }
    later()
    window.addEventListener('scroll', later, { passive: true })
    window.addEventListener('resize', later)
    // Results and pickers grow the page without a scroll.
    const ro = new ResizeObserver(later)
    ro.observe(document.body)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', later)
      window.removeEventListener('resize', later)
      ro.disconnect()
    }
  }, [])
  return { ref, tucked }
}
