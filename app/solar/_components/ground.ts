import { PMTiles } from 'pmtiles'
import { MAP_DATA } from '@/lib/map/mapData'
import { groundFrom, type Ground } from '@/lib/energy/engine/surroundings'

/** The lie of the land and the skyline round a roof, read from our own terrain map (one point about every 70 m). */
const Z = 11
let source: PMTiles | null = null
const tiles = new Map<string, Promise<Uint8ClampedArray | null>>()

function tile(x: number, y: number): Promise<Uint8ClampedArray | null> {
  const key = `${x}/${y}`
  let t = tiles.get(key)
  if (!t) {
    t = (async () => {
      source ??= new PMTiles(window.location.origin + MAP_DATA.terrain)
      const got = await source.getZxy(Z, x, y)
      if (!got) return null
      const img = await createImageBitmap(new Blob([got.data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      const c = document.createElement('canvas')
      c.width = c.height = 256
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0, 256, 256)
      return ctx.getImageData(0, 0, 256, 256).data
    })()
    t.catch(() => tiles.delete(key))
    tiles.set(key, t)
  }
  return t
}

export async function readGround(lat: number, lng: number): Promise<Ground | null> {
  const n = 256 * 2 ** Z
  const s = Math.sin((lat * Math.PI) / 180)
  const [px, py] = [((lng + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]
  const metres = (40_075_016.7 * Math.cos((lat * Math.PI) / 180)) / n
  const reach = 12_000 / metres + 2
  const [x0, x1, y0, y1] = [px - reach, px + reach, py - reach, py + reach].map((v) => Math.floor(v / 256))
  const got = new Map<string, Uint8ClampedArray | null>()
  await Promise.all(Array.from({ length: (x1 - x0 + 1) * (y1 - y0 + 1) }, async (_, i) => {
    const [x, y] = [x0 + (i % (x1 - x0 + 1)), y0 + Math.floor(i / (x1 - x0 + 1))]
    got.set(`${x}/${y}`, await tile(x, y))
  }))
  const at = (x: number, y: number): number | null => {
    const d = got.get(`${Math.floor(x / 256)}/${Math.floor(y / 256)}`)
    if (!d) return null
    const i = ((y & 255) * 256 + (x & 255)) * 4
    return Math.max(0, d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768) // the sea bed counts as sea level
  }
  return groundFrom((e, north) => {
    const [x, y] = [px + e / metres - 0.5, py - north / metres - 0.5]
    const [fx, fy] = [Math.floor(x), Math.floor(y)]
    const v = [at(fx, fy), at(fx + 1, fy), at(fx, fy + 1), at(fx + 1, fy + 1)]
    if (v.some((q) => q == null)) return null
    const [a, b, c, d] = v as number[]
    const [u, w] = [x - fx, y - fy]
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w
  })
}
