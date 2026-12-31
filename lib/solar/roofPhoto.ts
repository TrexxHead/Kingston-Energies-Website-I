/**
 * A customer's own photo of their roof from above (a drone, looking straight
 * down). What the camera wrote in the file (where it was, how high, which way
 * it faced) puts it on the map at about the right size.
 */
export interface PhotoFacts {
  lat?: number
  lng?: number
  /** Metres above where it took off (drones that record it). */
  heightM?: number
  /** Which way the top of the picture points, degrees clockwise from north. */
  turnDeg?: number
  /** Camera angle: -90 is straight down. */
  lookDeg?: number
  /** Focal length as if on 35 mm film, which gives the width of view. */
  focal35?: number
}

export function readPhotoFacts(buf: ArrayBuffer): PhotoFacts {
  const out: PhotoFacts = {}
  try {
    exif(new DataView(buf), out)
  } catch { /* a damaged or missing block just leaves the facts out */ }
  // Drones write their height and direction as text (XMP), near the start of the file.
  const text = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 262_144)))
  const num = (name: string) => {
    const m = text.match(new RegExp(`${name}(?:="|>)\\s*([+-]?\\d+(?:\\.\\d+)?)`))
    return m ? Number(m[1]) : undefined
  }
  out.heightM = num('RelativeAltitude') ?? out.heightM
  out.turnDeg = num('GimbalYawDegree') ?? num('FlightYawDegree') ?? out.turnDeg
  out.lookDeg = num('GimbalPitchDegree') ?? out.lookDeg
  return out
}

function exif(d: DataView, out: PhotoFacts) {
  if (d.getUint16(0) !== 0xffd8) return
  let p = 2
  while (p + 4 < d.byteLength) {
    const marker = d.getUint16(p)
    const size = d.getUint16(p + 2)
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return
    if (marker === 0xffe1 && d.getUint32(p + 4) === 0x45786966) return tiff(d, p + 10, out)
    p += 2 + size
  }
}
function tiff(d: DataView, base: number, out: PhotoFacts) {
  const le = d.getUint16(base) === 0x4949
  const u16 = (o: number) => d.getUint16(o, le)
  const u32 = (o: number) => d.getUint32(o, le)
  const rat = (o: number) => u32(o) / (u32(o + 4) || 1)
  const entries = (at: number) => {
    const m = new Map<number, number>()
    for (let i = 0, n = u16(at); i < n; i++) m.set(u16(at + 2 + i * 12), at + 2 + i * 12 + 8)
    return m
  }
  const ifd = entries(base + u32(base + 4))
  const sub = ifd.get(0x8769)
  if (sub) {
    const f = entries(base + u32(sub)).get(0xa405)
    if (f && u16(f) > 0) out.focal35 = u16(f)
  }
  const gps = ifd.get(0x8825)
  if (!gps) return
  const g = entries(base + u32(gps))
  const angle = (tag: number, ref: number, minus: string) => {
    const [v, r] = [g.get(tag), g.get(ref)]
    if (!v) return undefined
    const o = base + u32(v)
    const deg = rat(o) + rat(o + 8) / 60 + rat(o + 16) / 3600
    return Number.isFinite(deg) && deg !== 0 ? (r && String.fromCharCode(d.getUint8(r)) === minus ? -deg : deg) : undefined
  }
  out.lat = angle(2, 1, 'S')
  out.lng = angle(4, 3, 'W')
  const dir = g.get(0x11)
  if (dir) out.turnDeg = rat(base + u32(dir))
}

/** Width of ground in the picture, from the height and the lens. Only when it looks straight down. */
export function groundWidthM(f: PhotoFacts, aspect: number): number | null {
  if (!f.heightM || !f.focal35 || f.heightM < 3 || (f.lookDeg != null && f.lookDeg > -80)) return null
  // "35 mm" focal lengths are matched on the diagonal of the frame (43.27 mm).
  const diagonal = (f.heightM * 43.27) / f.focal35
  return (diagonal * aspect) / Math.hypot(aspect, 1)
}
