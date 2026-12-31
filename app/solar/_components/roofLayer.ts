import type { PanelArt } from './panelArt'
import { metresApart, middle, step, type LngLat } from '@/lib/energy/engine/roofShape'

/**
 * Our own drawing over a map or satellite picture: roof parts, panels and the
 * corners being moved. One vector layer, so panels stay square and sharp at
 * any zoom and the same corners work on every map.
 */
export type Px = { x: number; y: number }
export interface RoofPhoto {
  url: string
  /** width ÷ height */
  aspect: number
  at: LngLat
  widthM: number
  /** Clockwise from north-up. */
  turnDeg: number
}
export interface RoofDrawing {
  roofs: LngLat[][]
  art: PanelArt
  /** Free places a panel could go, while panels are being added and removed. */
  spots: LngLat[][]
  /** The outline being drawn or changed, as open corners. */
  edit: { ring: LngLat[]; closed: boolean; corner: number | null; at: number } | null
  cut: LngLat[]
  photo: RoofPhoto | null
  /** Show the photo's own corners, for lining it up. */
  photoEdit: boolean
  /** Taps mean something here, so a second tap must not zoom the map. */
  tapping: boolean
  /** How far the picture is blown up while a corner is held. */
  scale: number
}

export interface Handle {
  kind: 'corner' | 'side' | 'move' | 'photo'
  i: number
  at: LngLat
}
/** Screen pixels in one metre of ground at a place on the map. */
export const pxPerMetre = (at: LngLat, toPoint: (p: LngLat) => Px) => { const [a, b] = [toPoint(at), toPoint(step(at, 20, 0))]; return Math.hypot(a.x - b.x, a.y - b.y) / 20 }
/**
 * What can be grabbed: every corner, the middle of each side (makes a new
 * corner), and the whole outline. On a roof that's small on the screen the
 * last one sits below it, and short sides lose theirs, so nothing piles up.
 */
export function handlesOf(d: Pick<RoofDrawing, 'edit' | 'photo' | 'photoEdit'>, pxPerM: number): Handle[] {
  if (d.photoEdit && d.photo) return [...photoCorners(d.photo).map((at, i) => ({ kind: 'photo' as const, i, at })), { kind: 'move', i: 0, at: d.photo.at }]
  if (!d.edit) return []
  const r = d.edit.ring
  const out: Handle[] = r.map((at, i) => ({ kind: 'corner', i, at }))
  if (d.edit.closed && r.length > 2) {
    const c = middle(r)
    const small = Math.min(...r.map((a) => metresApart(a, c))) * pxPerM < 62
    out.push({ kind: 'move', i: 0, at: small ? step([c[0], Math.min(...r.map((q) => q[1]))], 0, -58 / pxPerM) : c })
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (metresApart(a, b) * pxPerM > 58) out.push({ kind: 'side', i, at: mid(a, b) }) })
  }
  return out
}
const mid = (a: LngLat, b: LngLat): LngLat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

const PER_DEG = 111_195
export function photoCorners(p: RoofPhoto): LngLat[] {
  const t = (p.turnDeg * Math.PI) / 180
  const [w, h] = [p.widthM / 2, p.widthM / p.aspect / 2]
  return ([[-w, h], [w, h], [w, -h], [-w, -h]] as const).map(([x, y]) => photoPoint(p, x * Math.cos(t) + y * Math.sin(t), -x * Math.sin(t) + y * Math.cos(t)))
}
const photoPoint = (p: RoofPhoto, east: number, north: number): LngLat => [p.at[0] + east / (PER_DEG * Math.cos((p.at[1] * Math.PI) / 180)), p.at[1] + north / PER_DEG]
/** A place in the photo (0–1 from its top left) on the map. */
export function onPhoto(p: RoofPhoto, u: number, v: number): LngLat {
  const [a, b, , d] = photoCorners(p)
  return [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v]
}

export interface RoofLayer {
  svg: SVGSVGElement
  paint(d: RoofDrawing, toPoint: (p: LngLat) => Px, base: boolean): void
}
const NS = 'http://www.w3.org/2000/svg'

export function createRoofLayer(): RoofLayer {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:2'
  const image = document.createElementNS(NS, 'image')
  image.setAttribute('preserveAspectRatio', 'none')
  const g = document.createElementNS(NS, 'g')
  svg.append(image, g)
  return {
    svg,
    paint(d, toPoint, base) {
      const k = 1 / d.scale
      const f = (n: number) => n.toFixed(2)
      const pts = (r: LngLat[]) => r.map((p) => { const q = toPoint(p); return `${f(q.x)},${f(q.y)}` }).join(' ')
      const poly = (r: LngLat[], a: string) => `<polygon points="${pts(r)}" ${a}/>`
      const line = (r: LngLat[], a: string) => `<polyline points="${pts(r)}" fill="none" ${a}/>`
      const out: string[] = []

      if (d.photo) {
        const [a, b, , c] = photoCorners(d.photo).map(toPoint)
        if (image.getAttribute('href') !== d.photo.url) image.setAttribute('href', d.photo.url)
        image.setAttribute('width', '1000')
        image.setAttribute('height', '1000')
        image.setAttribute('transform', `matrix(${[(b.x - a.x) / 1000, (b.y - a.y) / 1000, (c.x - a.x) / 1000, (c.y - a.y) / 1000, a.x, a.y].map((n) => n.toFixed(6)).join(' ')})`)
        image.style.opacity = d.photoEdit ? '0.72' : '1'
        image.style.display = ''
      } else image.style.display = 'none'

      if (base || d.photo) {
        const laid = d.art.panels.length > 0
        // Once panels are on, the picture of the roof stays clear and only its edge is marked.
        d.roofs.forEach((r, i) => d.edit?.at === i || out.push(poly(r, `fill="#ffc83d" fill-opacity="${laid ? 0.05 : 0.25}" stroke="#ffc83d" stroke-width="${f((laid ? 1.8 : 2.5) * k)}" stroke-linejoin="round"`)))
        for (const p of d.art.ridges) out.push(line(p, `stroke="#fff" stroke-opacity=".75" stroke-width="${f(1.2 * k)}" stroke-dasharray="${f(5 * k)} ${f(4 * k)}"`))
        for (const p of d.art.shadows) out.push(poly(p, 'fill="#000" fill-opacity=".38"'))
        for (const p of d.art.panels) out.push(poly(p, `fill="#13213c" stroke="#d3d9de" stroke-width="${f(1 * k)}" stroke-linejoin="round"`))
        if (d.art.cells.length) out.push(`<g stroke="#6f86aa" stroke-opacity=".6" stroke-width="${f(0.5 * k)}">${d.art.cells.map((p) => line(p, '')).join('')}</g>`)
        for (const p of d.art.trees) out.push(poly(p, `fill="#2f7d3f" fill-opacity=".4" stroke="#8ff0a8" stroke-width="${f(1.5 * k)}"`))
        for (const p of d.art.items) out.push(poly(p, `fill="#1d1f21" fill-opacity=".6" stroke="#fff" stroke-opacity=".85" stroke-width="${f(1 * k)}"`))
      }
      for (const p of d.spots) out.push(poly(p, `fill="#fff" fill-opacity=".16" stroke="#fff" stroke-width="${f(1.4 * k)}" stroke-dasharray="${f(3 * k)} ${f(3 * k)}"`))

      const dot = (p: LngLat, r: number, a: string) => { const q = toPoint(p); return `<circle cx="${f(q.x)}" cy="${f(q.y)}" r="${f(r * k)}" ${a}/>` }
      const move = (p: LngLat) => {
        const q = toPoint(p)
        return `<g transform="translate(${f(q.x)} ${f(q.y)}) scale(${f(k)})"><circle r="19" fill="#1f1f23" fill-opacity=".88" stroke="#fff" stroke-width="2"/><path d="M0-10V10M-10 0H10M-3-7 0-10 3-7M-3 7 0 10 3 7M-7-3-10 0-7 3M7-3 10 0 7 3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`
      }
      if (d.photoEdit && d.photo) {
        const c = photoCorners(d.photo)
        out.push(poly(c, `fill="none" stroke="#fff" stroke-width="${f(2 * k)}"`))
        for (const p of c) out.push(dot(p, 10, 'fill="#fff" stroke="#1f1f23" stroke-width="2.5"'))
        out.push(move(d.photo.at))
      } else if (d.edit) {
        const { ring, closed, corner } = d.edit
        const wide = `stroke="#0b2c52" stroke-opacity=".55" stroke-width="${f(5 * k)}" stroke-linejoin="round"`
        const thin = `stroke="#6db6ff" stroke-width="${f(2.5 * k)}" stroke-linejoin="round"`
        if (closed && ring.length > 2) out.push(poly(ring, `fill="#4da3ff" fill-opacity=".1" ${wide}`), poly(ring, `fill="none" ${thin}`))
        else if (ring.length > 1) {
          out.push(line(ring, wide), line(ring, thin))
          if (ring.length > 2) out.push(line([ring[ring.length - 1], ring[0]], `${thin} stroke-dasharray="${f(5 * k)} ${f(5 * k)}" stroke-opacity=".7"`))
        }
        // How long each side is, where there's room to read it.
        const sides = ring.length > 1 ? ring.map((a, i) => [a, ring[(i + 1) % ring.length]] as const).slice(0, closed ? undefined : -1) : []
        const c = middle(ring)
        const cq = toPoint(c)
        for (const [a, b] of sides) {
          const [p, q] = [toPoint(a), toPoint(b)]
          const len = Math.hypot(q.x - p.x, q.y - p.y)
          if (len < 58 * k) continue
          const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2]
          const n = [-(q.y - p.y) / len, (q.x - p.x) / len]
          const s = (mx - cq.x) * n[0] + (my - cq.y) * n[1] < 0 ? -1 : 1
          out.push(`<text x="${f(mx + n[0] * s * 22 * k)}" y="${f(my + n[1] * s * 22 * k + 4 * k)}" text-anchor="middle" font-size="${f(12.5 * k)}" font-weight="700" fill="#fff" stroke="#10131a" stroke-width="${f(3.5 * k)}" paint-order="stroke" stroke-linejoin="round">${metresApart(a, b).toFixed(1)} m</text>`)
        }
        for (const h of handlesOf(d, pxPerMetre(ring[0], toPoint))) {
          if (d.scale > 1 && (h.i === corner || h.kind === 'move')) continue
          if (h.kind === 'side') out.push(dot(h.at, 5, `fill="#fff" fill-opacity=".85" stroke="#1767c9" stroke-width="${f(1.5 * k)}"`))
          else if (h.kind === 'move') out.push(move(h.at))
          else if (h.kind === 'corner') out.push(dot(h.at, h.i === corner ? 11 : 8.5, `fill="${h.i === corner ? '#ffc83d' : '#fff'}" stroke="#1767c9" stroke-width="${f(3 * k)}"`))
        }
        if (corner != null && d.scale > 1 && ring[corner]) {
          // Held: an open ring with a fine cross, so the roof's own corner stays in sight.
          const q = toPoint(ring[corner])
          out.push(`<g transform="translate(${f(q.x)} ${f(q.y)}) scale(${f(k)})" fill="none"><circle r="26" stroke="#10131a" stroke-opacity=".6" stroke-width="5"/><circle r="26" stroke="#ffc83d" stroke-width="2.5"/><path d="M-26 0H-5M5 0H26M0-26V-5M0 5V26" stroke="#ffc83d" stroke-width="1.5"/><circle r="1.6" fill="#ffc83d"/></g>`)
        }
      }
      if (d.cut.length) {
        if (d.cut.length > 1) out.push(line(d.cut, `stroke="#ff5d5d" stroke-width="${f(3 * k)}" stroke-dasharray="${f(8 * k)} ${f(5 * k)}"`))
        for (const p of d.cut) out.push(dot(p, 8, `fill="#ff5d5d" stroke="#fff" stroke-width="${f(2.5 * k)}"`))
      }
      g.innerHTML = out.join('')
    },
  }
}

// ── Grabbing corners ─────────────────────────────────────────────────────
export interface GrabOptions {
  /** The element that holds the maps. It is blown up while a corner is held. */
  lens: HTMLElement
  view(): { toPoint(p: LngLat): Px; toLngLat(p: Px): LngLat } | null
  handles(toPoint: (p: LngLat) => Px): Handle[]
  /** A press on this handle became a hold or a drag. `scale` is how far the picture is blown up. */
  onDrag(h: Handle, to: LngLat, scale: number): void
  onDrop(h: Handle, to: LngLat, moved: boolean): void
}
const HOLD_MS = 160
/** Blown up until a metre is about this many pixels. */
const METRE_PX = 60
const MAX_SCALE = 3.5

/**
 * Lets a finger or mouse take hold of a corner on any of the maps. The press
 * is caught before the map sees it. While it's held, the picture is blown up
 * and the corner sits above the fingertip, so small movements are possible
 * and nothing is hidden. Anything that isn't a handle goes to the map.
 */
export function grabHandles(o: GrabOptions): () => void {
  const { lens } = o
  const frame = lens.parentElement!
  let held: { h: Handle; id: number; from: Px; at0: Px; at: LngLat; per: { x: LngLat; y: LngLat }; scale: number; lift: number; moved: boolean; zoomed: boolean; to: LngLat; t: ReturnType<typeof setTimeout> } | null = null
  let quiet = 0
  const where = (e: { clientX: number; clientY: number }): Px => { const r = frame.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const nearest = (p: Px, reach: number): Handle | null => {
    const v = o.view()
    if (!v) return null
    let best: { h: Handle; d: number } | null = null
    for (const h of o.handles(v.toPoint)) {
      const q = v.toPoint(h.at)
      // Real corners win over the points that would make new ones.
      const d = Math.hypot(q.x - p.x, q.y - p.y) + (h.kind === 'side' ? 7 : 0)
      if (d < reach + (h.kind === 'move' ? 4 : 0) && (!best || d < best.d)) best = { h, d }
    }
    return best?.h ?? null
  }
  const zoomIn = () => {
    if (!held || held.zoomed) return
    held.zoomed = true
    if (held.scale > 1) lens.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform .16s ease-out'
    place()
    o.onDrag(held.h, held.to, held.scale)
  }
  const place = () => {
    if (!held || held.scale <= 1) return
    const s = held.scale
    const [dx, dy] = [held.to[0] - held.at[0], held.to[1] - held.at[1]]
    // Pixels are linear over a roof, so the corner's place in the picture follows from how far it moved.
    const det = held.per.x[0] * held.per.y[1] - held.per.x[1] * held.per.y[0]
    const px = { x: held.at0.x + (dx * held.per.y[1] - dy * held.per.y[0]) / det, y: held.at0.y + (dy * held.per.x[0] - dx * held.per.x[1]) / det }
    const spot = { x: Math.min(frame.clientWidth - 30, Math.max(30, last.x)), y: Math.min(frame.clientHeight - 30, Math.max(70, last.y - held.lift)) }
    lens.style.transformOrigin = '0 0'
    lens.style.transform = `translate(${spot.x - px.x * s}px,${spot.y - px.y * s}px) scale(${s})`
  }
  let last: Px = { x: 0, y: 0 }
  const down = (e: PointerEvent) => {
    if (held || !e.isPrimary || e.button > 0) return
    const p = where(e)
    const h = nearest(p, e.pointerType === 'mouse' ? 16 : 27)
    const v = o.view()
    if (!h || !v) return
    e.stopPropagation()
    e.preventDefault()
    const at0 = v.toPoint(h.at)
    const [c, x, y] = [v.toLngLat(at0), v.toLngLat({ x: at0.x + 50, y: at0.y }), v.toLngLat({ x: at0.x, y: at0.y + 50 })]
    const per = { x: [(x[0] - c[0]) / 50, (x[1] - c[1]) / 50] as LngLat, y: [(y[0] - c[0]) / 50, (y[1] - c[1]) / 50] as LngLat }
    const pxPerM = 1 / Math.max(1e-9, metresApart(c, x) / 50)
    const fine = h.kind === 'corner' || h.kind === 'side'
    last = p
    held = { h, id: e.pointerId, from: p, at0, at: h.at, to: h.at, per, moved: false, zoomed: false, scale: fine ? Math.min(MAX_SCALE, Math.max(1, METRE_PX / pxPerM)) : 1, lift: e.pointerType === 'mouse' ? 0 : 84, t: setTimeout(zoomIn, HOLD_MS) }
    try { lens.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
  }
  const move = (e: PointerEvent) => {
    if (!held) {
      if (e.pointerType === 'mouse') lens.classList.toggle('is-grab', !!nearest(where(e), 16))
      return
    }
    if (e.pointerId !== held.id) return
    e.stopPropagation()
    const p = where(e)
    last = p
    const [dx, dy] = [(p.x - held.from.x) / held.scale, (p.y - held.from.y) / held.scale]
    if (!held.moved && Math.hypot(p.x - held.from.x, p.y - held.from.y) < 4) return
    held.moved = true
    held.to = [held.at[0] + dx * held.per.x[0] + dy * held.per.y[0], held.at[1] + dx * held.per.x[1] + dy * held.per.y[1]]
    if (!held.zoomed) zoomIn()
    else { lens.style.transition = 'none'; place(); o.onDrag(held.h, held.to, held.scale) }
  }
  const up = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return
    e.stopPropagation()
    clearTimeout(held.t)
    const { h, to, moved, scale } = held
    held = null
    quiet = Date.now()
    if (scale > 1) lens.style.transition = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : 'transform .2s ease-out'
    lens.style.transform = 'none'
    o.onDrop(h, to, moved && e.type !== 'pointercancel')
  }
  // The maps listen to different events; none of them may see a press we took, or the tap that ends it.
  const swallow = (e: Event) => {
    if (!held && Date.now() - quiet > 350) return
    e.stopPropagation()
    if (e.cancelable && e.type.startsWith('touch')) e.preventDefault()
  }
  const cap = { capture: true, passive: false } as const
  lens.addEventListener('pointerdown', down, cap)
  lens.addEventListener('pointermove', move, cap)
  lens.addEventListener('pointerup', up, cap)
  lens.addEventListener('pointercancel', up, cap)
  const others = ['touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'dblclick']
  for (const t of others) lens.addEventListener(t, swallow, cap)
  return () => {
    if (held) clearTimeout(held.t)
    lens.removeEventListener('pointerdown', down, cap)
    lens.removeEventListener('pointermove', move, cap)
    lens.removeEventListener('pointerup', up, cap)
    lens.removeEventListener('pointercancel', up, cap)
    for (const t of others) lens.removeEventListener(t, swallow, cap)
  }
}
