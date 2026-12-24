'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'

export interface MenuAction {
  label: string
  icon?: ReactNode
  onSelect?: () => void
  danger?: boolean
  /** Replaces the plain item, e.g. a hold-to-confirm button. Gets a close function. */
  render?: (close: () => void) => ReactNode
}

/**
 * Three-dot menu that grows out of the exact point that was pressed (or the
 * centre of the button for keyboard users), and flips when it would leave the screen.
 */
export default function OriginMenu({ label, actions, testId }: { label: string; actions: MenuAction[]; testId?: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const open = !!at

  const close = (refocus = true) => {
    setAt(null)
    if (refocus) btn.current?.focus()
  }

  useLayoutEffect(() => {
    const m = menu.current
    const b = btn.current
    if (!at || !m || !b) return
    const br = b.getBoundingClientRect()
    const w = m.offsetWidth
    const h = m.offsetHeight
    const flipX = br.right - w < 8
    const flipY = br.bottom + 8 + h > window.innerHeight - 80 && br.top - 8 - h > 8
    m.style.left = flipX ? '0' : 'auto'
    m.style.right = flipX ? 'auto' : '0'
    m.style.top = flipY ? 'auto' : 'calc(100% + 8px)'
    m.style.bottom = flipY ? 'calc(100% + 8px)' : 'auto'
    const left = flipX ? br.left : br.right - w
    const top = flipY ? br.top - 8 - h : br.bottom + 8
    m.style.transformOrigin = `${at.x - left}px ${at.y - top}px`
    m.dataset.in = 'true'
    m.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }, [at])

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setAt(null)
    }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open])

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key === 'Tab') return setAt(null)
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('button') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    const to = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1
    if (to >= 0) {
      e.preventDefault()
      items[to]?.focus()
    }
  }

  return (
    <span className="ke-om">
      <button
        ref={btn}
        type="button"
        className="ke-om-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-testid={testId}
        onClick={(e) => {
          if (open) return close()
          const r = e.currentTarget.getBoundingClientRect()
          // Keyboard and screen-reader clicks carry no pointer position.
          setAt(e.detail === 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: e.clientX, y: e.clientY })
        }}
      >
        <MoreHorizontal size={18} aria-hidden />
      </button>
      {open && (
        <div ref={menu} id={id} className="ke-om-menu" role="group" aria-label={label} onKeyDown={keys}>
          {actions.map((a) =>
            a.render ? (
              <div key={a.label}>{a.render(() => close(false))}</div>
            ) : (
              <button
                key={a.label}
                type="button"
                className={`ke-om-item${a.danger ? ' is-danger' : ''}`}
                onClick={() => {
                  close()
                  a.onSelect?.()
                }}
              >
                {a.icon} {a.label}
              </button>
            ),
          )}
        </div>
      )}
    </span>
  )
}
