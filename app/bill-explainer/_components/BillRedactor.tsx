'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { EyeOff, Plus, Trash2, Undo2 } from 'lucide-react'
import { muted } from '@/app/my-energy/_components/ui'
import { isUsable, nudge, rectFromPoints, starterBox, toImagePoint, type Rect } from '@/lib/bills/redact'

/**
 * Cover personal details on a bill photo before it's read (audit §9.3d). Drag across the
 * photo to black out a part, or add a box and move it with the keyboard. The copy that is
 * sent has the boxes painted into its pixels; the original photo never leaves the device.
 */
export default function BillRedactor({
  image,
  busy,
  onSend,
  onCancel,
  doneText = 'Read my bill',
}: {
  image: HTMLCanvasElement
  busy: boolean
  onSend: (covered: HTMLCanvasElement, boxes: number) => void
  onCancel: () => void
  doneText?: string
}) {
  const view = useRef<HTMLCanvasElement>(null)
  const [boxes, setBoxes] = useState<Rect[]>([])
  const [draft, setDraft] = useState<Rect | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const start = useRef<[number, number] | null>(null)
  const W = image.width
  const H = image.height

  useEffect(() => {
    const c = view.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.drawImage(image, 0, 0)
    ctx.fillStyle = '#000'
    for (const b of boxes) ctx.fillRect(b.x, b.y, b.w, b.h)
    if (draft) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'
      ctx.fillRect(draft.x, draft.y, draft.w, draft.h)
    }
    if (sel != null && boxes[sel]) {
      const b = boxes[sel]
      ctx.lineWidth = Math.max(3, W / 300)
      ctx.strokeStyle = '#7bd23f'
      ctx.strokeRect(b.x, b.y, b.w, b.h)
    }
  }, [image, boxes, draft, sel, W])

  const point = (e: PointerEvent<HTMLCanvasElement>) => toImagePoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), W, H)

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = point(e)
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!start.current) return
    const [x, y] = point(e)
    setDraft(rectFromPoints(start.current[0], start.current[1], x, y, W, H))
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    if (!start.current) return
    const [x, y] = point(e)
    const r = rectFromPoints(start.current[0], start.current[1], x, y, W, H)
    start.current = null
    setDraft(null)
    if (isUsable(r)) {
      setBoxes((bs) => [...bs, r])
      setSel(boxes.length)
    }
  }

  function add() {
    setBoxes((bs) => [...bs, starterBox(W, H, bs.length)])
    setSel(boxes.length)
  }
  function remove(i: number) {
    setBoxes((bs) => bs.filter((_, k) => k !== i))
    setSel(null)
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const step = Math.max(4, Math.round(W / 60))
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const m = d[e.key]
    if (m) {
      e.preventDefault()
      setBoxes((bs) => bs.map((b, k) => (k === i ? nudge(b, m[0], m[1], W, H, e.shiftKey) : b)))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      remove(i)
    }
  }

  function send() {
    const out = document.createElement('canvas')
    out.width = W
    out.height = H
    const ctx = out.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    ctx.fillStyle = '#000'
    for (const b of boxes) ctx.fillRect(b.x, b.y, b.w, b.h)
    onSend(out, boxes.length)
  }

  const btn = { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '6px 12px', borderRadius: 999, border: '1px solid var(--ke-dark-hairline)', background: 'transparent', color: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' } as const

  return (
    <div data-testid="bill-redactor" style={{ display: 'grid', gap: 10 }}>
      <p style={{ ...muted, margin: 0, fontSize: 13, lineHeight: 1.5 }} id="bill-redact-help">
        <EyeOff size={14} aria-hidden style={{ verticalAlign: '-2px' }} /> <strong>Optional:</strong> cover your name, address and account number. Drag across them on the photo, or use “Add a box” and move it with the arrow keys (Shift + arrows to resize). Anything under a box is blacked out in the copy we send; the original photo stays on your device.
      </p>
      <canvas
        ref={view}
        width={W}
        height={H}
        role="img"
        aria-label={`Your bill photo${boxes.length ? `, with ${boxes.length} part${boxes.length === 1 ? '' : 's'} covered` : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => ((start.current = null), setDraft(null))}
        data-testid="bill-redact-canvas"
        style={{ width: '100%', maxWidth: `calc(70vh * ${W / H})`, height: 'auto', justifySelf: 'center', borderRadius: 10, touchAction: 'none', cursor: 'crosshair', background: '#111' }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="group" aria-label="Covered parts" aria-describedby="bill-redact-help">
        <button type="button" style={btn} onClick={add} data-testid="bill-redact-add">
          <Plus size={14} aria-hidden /> Add a box
        </button>
        {boxes.map((_, i) => (
          <span key={i} style={{ display: 'inline-flex', gap: 4 }}>
            <button type="button" style={{ ...btn, borderColor: sel === i ? 'var(--ke-accent-text)' : undefined }} aria-pressed={sel === i} onClick={() => setSel(i)} onKeyDown={(e) => keys(e, i)} data-testid={`bill-redact-box-${i}`}>
              Box {i + 1}
            </button>
            <button type="button" style={btn} aria-label={`Remove box ${i + 1}`} onClick={() => remove(i)}>
              <Trash2 size={14} aria-hidden />
            </button>
          </span>
        ))}
        {boxes.length > 0 && (
          <button type="button" style={btn} onClick={() => remove(boxes.length - 1)}>
            <Undo2 size={14} aria-hidden /> Undo
          </button>
        )}
      </div>
      <p role="status" style={{ ...muted, margin: 0, fontSize: 12.5 }} data-testid="bill-redact-count">
        {boxes.length ? `${boxes.length} part${boxes.length === 1 ? '' : 's'} covered.` : 'Nothing covered yet — you can also send it as it is.'}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button
          type="button"
          onClick={send}
          disabled={busy}
          data-testid="bill-redact-send"
          style={{ ...btn, border: 0, background: 'var(--ke-green-500)', color: '#0d1714', padding: '10px 16px', fontSize: 14 }}
        >
          {busy ? 'Reading your bill…' : doneText}
        </button>
        <button type="button" style={btn} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  )
}
