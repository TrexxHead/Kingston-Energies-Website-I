/**
 * Covering personal details on a bill photo before it leaves the browser (audit §9.3d).
 * Boxes are painted solid into the pixels of the copy that is sent, so what's under a
 * box never leaves the device. Pure geometry here; the canvas work is in BillRedactor.
 */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Smallest box kept from a drag, in image pixels — smaller is treated as a click. */
export const MIN_BOX = 8

/** A box from two corners in any order, clipped to the image. */
export function rectFromPoints(ax: number, ay: number, bx: number, by: number, imgW: number, imgH: number): Rect {
  const x1 = clamp(Math.min(ax, bx), 0, imgW)
  const y1 = clamp(Math.min(ay, by), 0, imgH)
  const x2 = clamp(Math.max(ax, bx), 0, imgW)
  const y2 = clamp(Math.max(ay, by), 0, imgH)
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

export function isUsable(r: Rect): boolean {
  return r.w >= MIN_BOX && r.h >= MIN_BOX
}

/** Keyboard editing: move (or with `resize`, grow/shrink) a box, keeping it inside the image. */
export function nudge(r: Rect, dx: number, dy: number, imgW: number, imgH: number, resize = false): Rect {
  if (resize) {
    const w = clamp(r.w + dx, MIN_BOX, imgW - r.x)
    const h = clamp(r.h + dy, MIN_BOX, imgH - r.y)
    return { ...r, w, h }
  }
  return { ...r, x: clamp(r.x + dx, 0, imgW - r.w), y: clamp(r.y + dy, 0, imgH - r.h) }
}

/** A new box for keyboard users: a third of the width, a tenth of the height, near the top. */
export function starterBox(imgW: number, imgH: number, existing: number): Rect {
  const w = Math.round(imgW / 3)
  const h = Math.max(MIN_BOX, Math.round(imgH / 10))
  const step = Math.round(imgH / 12) * (existing % 8)
  return { x: Math.round(imgW / 20), y: clamp(Math.round(imgH / 20) + step, 0, imgH - h), w, h }
}

/** Map a point on the displayed (scaled) image to image pixels. */
export function toImagePoint(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }, imgW: number, imgH: number): [number, number] {
  return [((clientX - box.left) / box.width) * imgW, ((clientY - box.top) / box.height) * imgH]
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi))
}
