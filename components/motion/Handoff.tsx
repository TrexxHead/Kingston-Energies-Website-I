'use client'

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { reducedMotion } from './reduced'

/**
 * Skeleton handoff: when the data arrives, each skeleton block travels to the
 * place and size of the real thing it stood for, then dissolves into it. Pair
 * them with the same `data-hand="name"` in the skeleton and in the content;
 * unpaired pieces simply cross-fade.
 */
export default function Handoff({ ready, skeleton, children, label = 'Loading', style }: { ready: boolean; skeleton: ReactNode; children: ReactNode; label?: string; style?: CSSProperties }) {
  const root = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'wait' | 'morph' | 'done'>(ready ? 'done' : 'wait')
  const ghosts = useRef<{ key: string; el: HTMLElement; r: { left: number; top: number; width: number; height: number } }[]>([])
  const oldH = useRef(0)

  if (!ready && phase !== 'wait') setPhase('wait')

  // Copy the skeleton blocks the moment before the content replaces them.
  useLayoutEffect(() => {
    const el = root.current
    if (!el || phase !== 'wait') return
    if (!ready) {
      const snap = () => {
        oldH.current = el.offsetHeight
        // Kept relative to this box, so scrolling while waiting doesn't matter.
        const b = el.getBoundingClientRect()
        ghosts.current = [...el.querySelectorAll<HTMLElement>('[data-hand]')].map((n) => {
          const r = n.getBoundingClientRect()
          return { key: n.dataset.hand!, el: n.cloneNode(true) as HTMLElement, r: { left: r.left - b.left, top: r.top - b.top, width: r.width, height: r.height } }
        })
      }
      snap()
      const ro = new ResizeObserver(snap)
      ro.observe(el)
      return () => ro.disconnect()
    }
    setPhase(reducedMotion() ? 'done' : 'morph')
  }, [ready, phase])

  useLayoutEffect(() => {
    const el = root.current
    if (!el || phase !== 'morph') return
    const now = el.getBoundingClientRect()
    const layer = document.createElement('div')
    layer.className = 'ke-hand-layer'
    layer.setAttribute('aria-hidden', 'true')
    const anims: Animation[] = []
    const EASE = 'cubic-bezier(.3,.9,.3,1)'
    const real = new Map<string, HTMLElement[]>()
    el.querySelectorAll<HTMLElement>('[data-hand]').forEach((n) => real.set(n.dataset.hand!, [...(real.get(n.dataset.hand!) ?? []), n]))
    ghosts.current.forEach((g, i) => {
      const target = real.get(g.key)?.shift()
      const t = target?.getBoundingClientRect()
      const from = g.r
      const to = t ? { left: t.left - now.left, top: t.top - now.top, width: t.width, height: t.height } : from
      g.el.removeAttribute('data-hand')
      Object.assign(g.el.style, { position: 'absolute', margin: '0', left: '0', top: '0', width: 'auto', height: 'auto' })
      const px = (r: typeof from) => ({ transform: `translate(${r.left}px,${r.top}px)`, width: `${r.width}px`, height: `${r.height}px` })
      layer.appendChild(g.el)
      const delay = Math.min(i * 28, 220)
      anims.push(g.el.animate([{ ...px(from), opacity: 1 }, { ...px(to), opacity: 1, offset: 0.55 }, { ...px(to), opacity: 0 }], { duration: 560, delay, easing: EASE, fill: 'both' }))
      if (target) anims.push(target.animate([{ opacity: 0, filter: 'blur(6px)' }, { opacity: 0, filter: 'blur(6px)', offset: 0.42 }, { opacity: 1, filter: 'blur(0)' }], { duration: 560, delay, easing: 'ease-out', fill: 'backwards' }))
    })
    if (oldH.current && Math.abs(oldH.current - now.height) > 4) anims.push(el.animate([{ height: `${oldH.current}px` }, { height: `${now.height}px` }], { duration: 420, easing: EASE }))
    el.appendChild(layer)
    let live = true
    Promise.allSettled(anims.map((a) => a.finished)).then(() => {
      layer.remove()
      if (live) setPhase('done')
    })
    return () => {
      live = false
      anims.forEach((a) => a.cancel())
      layer.remove()
    }
  }, [phase])

  return (
    <div ref={root} className="ke-hand" style={style} aria-busy={!ready}>
      {ready && phase !== 'wait' ? children : (
        <div role="status">
          <span className="ke-sr-only">{label}…</span>
          <div aria-hidden>{skeleton}</div>
        </div>
      )}
    </div>
  )
}

/** One skeleton block; `hand` names the piece of real content it becomes. */
export function Bone({ hand, w = '100%', h = 14, r = 8, style }: { hand?: string; w?: number | string; h?: number | string; r?: number | string; style?: CSSProperties }) {
  return <span data-hand={hand} className="ke-bone" style={{ width: w, height: h, borderRadius: r, ...style }} />
}
