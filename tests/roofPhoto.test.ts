import { describe, expect, it } from 'vitest'
import { groundWidthM, readPhotoFacts } from '@/lib/solar/roofPhoto'
import { cleanRoofReading } from '@/lib/solar/roofReading'

/** A tiny JPEG header with GPS and lens details, as a drone writes them. */
function drone(xmp = ''): ArrayBuffer {
  const b = new Uint8Array(600)
  const d = new DataView(b.buffer)
  const T = 12
  d.setUint16(0, 0xffd8); d.setUint16(2, 0xffe1); d.setUint16(4, 400); d.setUint32(6, 0x45786966)
  const u16 = (o: number, v: number) => d.setUint16(T + o, v, true)
  const u32 = (o: number, v: number) => d.setUint32(T + o, v, true)
  const entry = (o: number, tag: number, type: number, n: number, v: number) => (u16(o, tag), u16(o + 2, type), u32(o + 4, n), u32(o + 8, v))
  u16(0, 0x4949); u16(2, 42); u32(4, 8)
  u16(8, 2); entry(10, 0x8769, 4, 1, 60); entry(22, 0x8825, 4, 1, 90)
  u16(60, 1); entry(62, 0xa405, 3, 1, 24)
  u16(90, 4); entry(92, 1, 2, 2, 'N'.charCodeAt(0)); entry(104, 2, 5, 3, 200); entry(116, 3, 2, 2, 'W'.charCodeAt(0)); entry(128, 4, 5, 3, 230)
  ;[[18, 1], [0, 1], [3600, 100]].forEach(([a, c], i) => (u32(200 + i * 8, a), u32(204 + i * 8, c)))
  ;[[76, 1], [48, 1], [0, 1]].forEach(([a, c], i) => (u32(230 + i * 8, a), u32(234 + i * 8, c)))
  b.set(new TextEncoder().encode(xmp), 420)
  return b.buffer
}

describe('a customer’s own roof photo', () => {
  it('reads where, how high and which way from the file', () => {
    const f = readPhotoFacts(drone('drone-dji:RelativeAltitude="+30.0" drone-dji:GimbalYawDegree="-12.5" drone-dji:GimbalPitchDegree="-90.0"'))
    expect(f.lat).toBeCloseTo(18.01, 6)
    expect(f.lng).toBeCloseTo(-76.8, 6)
    expect(f).toMatchObject({ focal35: 24, heightM: 30, turnDeg: -12.5, lookDeg: -90 })
    expect(groundWidthM(f, 4 / 3)).toBeCloseTo((30 * 43.27) / 24 * 0.8, 6)
  })
  it('claims nothing it can’t work out', () => {
    expect(readPhotoFacts(new ArrayBuffer(40))).toEqual({ heightM: undefined, turnDeg: undefined, lookDeg: undefined })
    expect(groundWidthM({ heightM: 30, focal35: 24, lookDeg: -45 }, 1.5)).toBeNull()
    expect(groundWidthM({ focal35: 24 }, 1.5)).toBeNull()
  })
  it('keeps separate roofs separate and drops what can’t be one', () => {
    const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }]
    const part = { material: 'corrugated_metal', shape: 'four_slopes', level: 'higher', sure: 'clear' } as const
    const r = cleanRoofReading({ picture: 'overhead_photo', note: ' ok ', items: [{ kind: 'water_tank', at: { x: 500, y: 1200 } }], parts: [
      { ...part, corners: sq(100, 100, 100) },
      { ...part, corners: sq(300, 300, 400), material: 'concrete_slab', shape: 'flat' },
      { ...part, corners: sq(10, 10, 5) },
      { ...part, corners: sq(10, 10, 300).slice(0, 2) },
      { ...part, corners: sq(700, 700, 150), material: 'concrete_slab', shape: 'two_slopes', level: 'lower' },
    ] })
    expect(r.parts.map((p) => [p.type, p.shape, p.level])).toEqual([['flat', 'unsure', 0], [null, 'two', -3], ['zinc', 'four', 3]])
    expect(r.items[0].at).toEqual([0.5, 1])
    expect(r.note).toBe('ok')
  })
})
