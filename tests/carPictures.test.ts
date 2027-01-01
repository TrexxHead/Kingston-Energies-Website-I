import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'fs'
import { BODY_PHOTOS, PICTURED_CARS, photoMatch, shapesOf } from '@/lib/vehicles/carPhotos'
import { PICK_BRANDS, POPULAR_PICKS, QUICK_PICKS, searchPicks } from '@/lib/vehicles/quickPicks'

const slugOf = (...a: Parameters<typeof photoMatch>) => photoMatch(...a).photo.slug

/** Width and height from a WebP header (VP8X, lossy or lossless). */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file)
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  const bits = b.readUInt32LE(21)
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
}

describe('car pictures', () => {
  it('shows the real car as soon as it is tapped, before any year is given', () => {
    for (const p of QUICK_PICKS) expect(slugOf(p.make, p.model, undefined, p.bodyStyle), `${p.make} ${p.model}`).toBe(p.photo.slug)
  })
  it('uses the shape the owner picked, and the year once there is one', () => {
    expect(slugOf('Nissan', 'Leaf', undefined, 'hatchback', 'leaf1')).toBe('leaf1')
    expect(slugOf('Nissan', 'Leaf', 2013, 'hatchback')).toBe('leaf1')
    expect(slugOf('Nissan', 'Leaf', 2020, 'hatchback', 'leaf1')).toBe('leaf')
    expect(slugOf('Toyota', 'Aqua', 2015, 'hatchback')).toBe('aqua1')
    expect(slugOf('Nissan', 'Leaf', 20, 'hatchback')).toBe('leaf')
  })
  it('never shows the wrong generation or a lookalike name', () => {
    expect(slugOf('Tesla', 'Model 3', 2019, 'sedan')).toBe('body-sedan')
    expect(slugOf('BYD', 'Sealion 7', 2025, 'suv')).toBe('sealion7')
    expect(slugOf('BYD', 'Seal', 2025, 'sedan')).toBe('seal')
    expect(slugOf('BMW', 'iX', 2023, 'suv')).toBe('ix')
    expect(slugOf('BMW', 'iX3', 2026, 'suv')).toBe('ix3')
    expect(slugOf('Arcfox', 'T1', undefined, 'hatchback')).toBe('arcfoxt1')
    expect(slugOf('Jetour', 'T1', undefined, 'suv')).toBe('t1')
    expect(slugOf('Porsche', 'Taycan', 2024, 'sedan')).toBe('body-sedan')
    expect(shapesOf('Nissan', 'Leaf').map((c) => c.id)).toEqual(['leaf3', 'leaf', 'leaf1'])
  })
  it('has every picture, paint layer and tile on disk, at the size it says', () => {
    for (const ph of [...PICTURED_CARS.map((c) => c.photo), ...Object.values(BODY_PHOTOS)]) {
      const at = (s: string) => `public/images/cars/${ph.slug}${s}.webp`
      for (const s of ['-paint', '-t']) expect(existsSync(at(s)), at(s)).toBe(true)
      expect(webpSize(at('')), ph.slug).toEqual([ph.w, ph.h])
    }
  })
  it('puts the brands seen most first, and finds cars by either name', () => {
    expect(PICK_BRANDS.slice(0, 4)).toEqual(['BYD', 'Jetour', 'MG', 'BMW'])
    expect(POPULAR_PICKS).toHaveLength(15)
    expect(searchPicks('yuan plus')[0].id).toBe('atto3')
    expect(searchPicks('atto 3')[0].id).toBe('atto3')
    expect(searchPicks('toyota aqua').map((p) => p.id)).toEqual(['aqua'])
    expect(searchPicks('zzz')).toEqual([])
  })
})
