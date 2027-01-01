import { describe, it, expect } from 'vitest'
import { isUsable, nudge, rectFromPoints, starterBox, toImagePoint, MIN_BOX } from '@/lib/bills/redact'

describe('bill photo redaction geometry (audit §9.3d)', () => {
  it('builds a box from corners dragged in any direction, clipped to the photo', () => {
    expect(rectFromPoints(100, 80, 20, 10, 1000, 800)).toEqual({ x: 20, y: 10, w: 80, h: 70 })
    expect(rectFromPoints(-50, -5, 2000, 900, 1000, 800)).toEqual({ x: 0, y: 0, w: 1000, h: 800 })
  })

  it('treats a click (tiny drag) as no box', () => {
    expect(isUsable(rectFromPoints(10, 10, 12, 13, 1000, 800))).toBe(false)
    expect(isUsable({ x: 0, y: 0, w: MIN_BOX, h: MIN_BOX })).toBe(true)
  })

  it('moves a box with the keyboard without leaving the photo', () => {
    const r = { x: 10, y: 10, w: 100, h: 50 }
    expect(nudge(r, -40, 0, 1000, 800)).toEqual({ x: 0, y: 10, w: 100, h: 50 })
    expect(nudge(r, 5000, 5000, 1000, 800)).toEqual({ x: 900, y: 750, w: 100, h: 50 })
  })

  it('resizes with Shift, never below the minimum or past the edge', () => {
    const r = { x: 900, y: 10, w: 50, h: 50 }
    expect(nudge(r, 500, 0, 1000, 800, true).w).toBe(100)
    expect(nudge(r, -500, -500, 1000, 800, true)).toEqual({ x: 900, y: 10, w: MIN_BOX, h: MIN_BOX })
  })

  it('places keyboard boxes inside the photo and staggers them', () => {
    const a = starterBox(1200, 1800, 0)
    const b = starterBox(1200, 1800, 1)
    expect(b.y).toBeGreaterThan(a.y)
    for (const r of [a, b, starterBox(1200, 1800, 7)]) {
      expect(r.x + r.w).toBeLessThanOrEqual(1200)
      expect(r.y + r.h).toBeLessThanOrEqual(1800)
    }
  })

  it('maps a point on the scaled-down picture to photo pixels', () => {
    expect(toImagePoint(150, 120, { left: 100, top: 100, width: 300, height: 450 }, 1200, 1800)).toEqual([200, 80])
  })
})
