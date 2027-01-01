import { type CalcResult, type Assumption, refuse, isPositive } from './result'
import { type RoofType, type SpecificYield, isSloped, SOLAR_DEFAULTS } from './solar'

/**
 * Roof utilisation and panel layout (audit §11.3).
 *
 * Replaces "usable share × area ÷ panel area" with two honest steps:
 *  1. a breakdown the visitor can follow — total → rooftop equipment →
 *     faces away from the sun → edge clearance → usable area;
 *  2. a layout that places real panel rectangles on the roof face that
 *     gets the sun: a sloped roof is split at its ridge and the panels are
 *     foreshortened by the pitch; a flat roof gets tilted racks square to the
 *     building, facing whichever side is nearest south, spaced so rows don't
 *     shade each other. Tanks, AC units and heaters are kept clear with room
 *     to walk round them, and their shadows are checked.
 * Every default is an assumption the visitor can change and is labelled.
 */

export const ROOF_LAYOUT = {
  /** Clear strip kept free around the roof edge (access, wind uplift at the edge). */
  edgeSetbackM: 0.6,
  /** Clear space kept around each tank, AC unit or heater for access. */
  equipmentClearanceM: 0.6,
  /** Long side ÷ short side of a typical residential panel (~1.72 × 1.13 m for 1.95 m²). */
  moduleAspect: 1.52,
  /** A gable or hip roof: about half its plan faces the sun. */
  halfRoofShare: 0.5,
  /** Gap between neighbouring panels on the same rail (clamps). */
  moduleGapM: 0.02,
  /** Clear path left between blocks of panels, so someone can reach every one to fix or clean it. */
  pathM: 0.9,
  /** Panels run no further than this before a path: up and down the roof, and along it. */
  blockDepthM: 4.7,
  blockWidthM: 12,
} as const

/** With no bill to go by, we start here rather than filling the roof. A size to try, not a recommendation. */
export const START_KWP = 5
export function startModules(fits: number, moduleWatts: number): number {
  return Math.min(Math.round((START_KWP * 1000) / moduleWatts), Math.max(1, Math.ceil(fits * 0.6)))
}

/** The sizes panels are commonly sold in. Sides are typical of each size on makers' datasheets; the quote names the actual panel. */
export const PANEL_SIZES = [
  { watts: 350, longM: 1.755, shortM: 1.038 },
  { watts: 430, longM: 1.722, shortM: 1.134 },
  { watts: 550, longM: 2.278, shortM: 1.134 },
  { watts: 600, longM: 2.465, shortM: 1.134 },
  { watts: 720, longM: 2.384, shortM: 1.303 },
] as const

/** Shade is checked from 9 am to 3 pm (solar time) at the June, December and equinox extremes. */
const SHADE_DAYS = [80, 172, 355]
const SHADE_HOURS = [9, 10, 11, 12, 13, 14, 15]
/** A panel shaded in more than this share of those checks is used last. */
export const SHADE_LIMIT = 0.1

export type EquipmentKind = 'water_tank' | 'ac_unit' | 'solar_heater' | 'existing_panel' | 'dish' | 'other'
/** Typical footprints — assumptions, shown with the figure. "Other" takes the visitor's own area. */
export const EQUIPMENT: Record<EquipmentKind, { label: string; lengthM: number; widthM: number; heightM: number }> = {
  water_tank: { label: 'Water tank', lengthM: 1.6, widthM: 1.6, heightM: 1.8 },
  ac_unit: { label: 'AC outdoor unit', lengthM: 0.9, widthM: 0.4, heightM: 0.7 },
  solar_heater: { label: 'Solar water heater', lengthM: 2, widthM: 1.6, heightM: 0.6 },
  existing_panel: { label: 'Existing solar panel', lengthM: 1.72, widthM: 1.13, heightM: 0.1 },
  dish: { label: 'Satellite dish or aerial', lengthM: 1, widthM: 1, heightM: 1 },
  other: { label: 'Something else', lengthM: 0, widthM: 0, heightM: 0 },
}
export const EQUIPMENT_KINDS = Object.keys(EQUIPMENT) as EquipmentKind[]

export interface Equipment {
  kind: EquipmentKind
  count: number
  /** For "other": the area it takes, m². */
  areaM2?: number
}

export function equipmentAreaM2(items: Equipment[], clearanceM: number = ROOF_LAYOUT.equipmentClearanceM): number {
  return items.reduce((a, e) => {
    const n = Math.max(0, Math.floor(e.count || 0))
    if (!n) return a
    if (e.kind === 'other') return a + n * Math.max(0, e.areaM2 ?? 0)
    const s = EQUIPMENT[e.kind]
    return a + n * (s.lengthM + 2 * clearanceM) * (s.widthM + 2 * clearanceM)
  }, 0)
}

// ── Geometry (local metres) ───────────────────────────────────────────────
export type Pt = [number, number]
const R = 6_371_008.8
const RAD = Math.PI / 180

/** A lng/lat ring as metres around its own centroid, without the closing point. */
export function toLocalMetres(ring: [number, number][]): { pts: Pt[]; origin: { lng: number; lat: number } } {
  const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring
  const lng0 = open.reduce((a, p) => a + p[0], 0) / Math.max(1, open.length)
  const lat0 = open.reduce((a, p) => a + p[1], 0) / Math.max(1, open.length)
  const k = Math.cos(lat0 * RAD)
  return { pts: open.map(([lng, lat]) => [R * (lng - lng0) * RAD * k, R * (lat - lat0) * RAD]), origin: { lng: lng0, lat: lat0 } }
}
export function fromLocalMetres(p: Pt, origin: { lng: number; lat: number }): [number, number] {
  return [origin.lng + p[0] / (R * RAD * Math.cos(origin.lat * RAD)), origin.lat + p[1] / (R * RAD)]
}

export function polygonArea(pts: Pt[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[(i + 1) % pts.length]
    s += x1 * y2 - x2 * y1
  }
  return Math.abs(s) / 2
}
export function perimeter(pts: Pt[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) s += Math.hypot(pts[(i + 1) % pts.length][0] - pts[i][0], pts[(i + 1) % pts.length][1] - pts[i][1])
  return s
}
export function inside(p: Pt, poly: Pt[]): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
export function distToEdges(p: Pt, poly: Pt[]): number {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const L = dx * dx + dy * dy
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0
    best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)))
  }
  return best
}
const rot = (p: Pt, a: number): Pt => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)]

export function moduleSides(moduleAreaM2: number, longSideM?: number): { longM: number; shortM: number } {
  const longM = longSideM ?? Math.sqrt(moduleAreaM2 * ROOF_LAYOUT.moduleAspect)
  return { longM, shortM: moduleAreaM2 / longM }
}

/** Sun height at solar noon on the shortest day — the usual rule for spacing tilted rows so they don't shade each other. */
export function winterNoonElevationDeg(latDeg: number): number {
  return 90 - Math.abs(latDeg) - 23.44
}

/** Unit vector (east, north) a face with this PVGIS aspect looks towards: 0 = south, 90 = west, −90 = east. */
export const facingVector = (aspectDeg: number): Pt => [-Math.sin(aspectDeg * RAD), -Math.cos(aspectDeg * RAD)]
/** Rotation of the panel rows for a face: rows run across the slope and "up" in the turned frame is away from the sun side. */
export const rowAngle = (aspectDeg: number) => -aspectDeg * RAD
export const norm180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

/** The four ways this building's sides face (PVGIS aspect, to the degree), nearest south first. */
export function buildingAspects(poly: Pt[]): number[] {
  let ang = 0
  let longest = -1
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L > longest) (longest = L), (ang = Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  const base = Math.round(-ang / RAD)
  return [0, 90, 180, 270].map((d) => norm180(base + d) || 0).sort((p, q) => Math.abs(p) - Math.abs(q) || p - q)
}
export function extent(poly: Pt[], v: Pt): [number, number] {
  const s = poly.map((p) => p[0] * v[0] + p[1] * v[1])
  return [Math.min(...s), Math.max(...s)]
}
/**
 * Which way the sunnier slope probably faces, from the outline alone: gable
 * and hip ridges usually run along the longer side, so the slopes face across
 * it. A starting guess for the visitor to correct, never a measurement.
 */
export function likelyFacing(poly: Pt[]): number {
  const opts = buildingAspects(poly)
  const depth = (a: number) => {
    const [lo, hi] = extent(poly, facingVector(a))
    return hi - lo
  }
  const across = Math.min(...opts.map(depth))
  return opts.find((a) => depth(a) <= across * 1.05) ?? opts[0]
}
export const nearestAspect = (poly: Pt[], aspectDeg: number): number =>
  buildingAspects(poly).reduce((best, a) => (Math.abs(norm180(a - aspectDeg)) < Math.abs(norm180(best - aspectDeg)) ? a : best))

/** The part of a polygon where p·v ≥ at (Sutherland–Hodgman, one edge). */
export function clipHalf(poly: Pt[], v: Pt, at: number): Pt[] {
  const out: Pt[] = []
  const d = (p: Pt) => p[0] * v[0] + p[1] * v[1] - at
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const [da, db] = [d(a), d(b)]
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    }
  }
  return out
}

/** Where the sun is: elevation and the unit vector (east, north, up) towards it. `solarHour` 12 = the sun at its highest. */
export function sunAt(latDeg: number, dayOfYear: number, solarHour: number): { elevationDeg: number; vec: [number, number, number] } {
  const dec = 23.44 * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365) * RAD
  const h = (solarHour - 12) * 15 * RAD
  const L = latDeg * RAD
  const up = Math.sin(L) * Math.sin(dec) + Math.cos(L) * Math.cos(dec) * Math.cos(h)
  const east = -Math.cos(dec) * Math.sin(h)
  const north = Math.cos(L) * Math.sin(dec) - Math.sin(L) * Math.cos(dec) * Math.cos(h)
  return { elevationDeg: Math.asin(up) / RAD, vec: [east, north, up] }
}

export interface Obstacle {
  kind: EquipmentKind
  x: number
  y: number
  lengthM: number
  widthM: number
  heightM: number
}
/** Something beside the roof that can shade it, in the section's metres: a neighbour, a tree or a higher part of the same home. */
export interface Blocker {
  poly: Pt[]
  /** How far its top stands above the eaves of this section. */
  aboveM: number
}
/** Is the sun at `vec` hidden from a point `riseM` above the eaves? */
export function hiddenBy(p: Pt, riseM: number, vec: [number, number, number], blockers: Blocker[]): boolean {
  const flat = Math.hypot(vec[0], vec[1])
  if (vec[2] <= 0) return true
  if (flat < 1e-6) return false
  const [dx, dy, tan] = [vec[0] / flat, vec[1] / flat, vec[2] / flat]
  return blockers.some((b) => {
    const over = b.aboveM - riseM
    if (over <= 0) return false
    if (inside(p, b.poly)) return true
    for (let i = 0; i < b.poly.length; i++) {
      const a = b.poly[i]
      const c = b.poly[(i + 1) % b.poly.length]
      const [ex, ey] = [c[0] - a[0], c[1] - a[1]]
      const det = ex * dy - ey * dx
      if (Math.abs(det) < 1e-9) continue
      const [ax, ay] = [a[0] - p[0], a[1] - p[1]]
      const t = (ex * ay - ey * ax) / det // metres to the edge, towards the sun
      const u = (dx * ay - dy * ax) / det
      if (t > 0 && u >= 0 && u <= 1 && t * tan < over) return true
    }
    return false
  })
}

export interface LayoutOptions {
  moduleAreaM2: number
  setbackM: number
  /** Racked tilt on a flat roof (rows need spacing); 0 for panels flush on a slope. */
  rackTiltDeg: number
  latDeg: number
  /** Which way the panels look (PVGIS aspect). Omitted: rows run along the longest side. */
  aspectDeg?: number
  /** Pitch of the slope the panels lie on; their plan depth is foreshortened by it. */
  slopeDeg?: number
  /** Things already on the roof, in the polygon's metres; panels keep clear of them. */
  obstacles?: Obstacle[]
  /** Let each row sit where it fits best, centred on the face, as on a hip roof's tapering slopes. */
  freeRows?: boolean
  /** Neighbours, trees and higher parts of the home that can shade it. */
  blockers?: Blocker[]
  clearanceM?: number
  /** Long side of the panel; omitted, a typical shape for its area. */
  moduleLongM?: number
  /** Other parts of the roof that lie over this one, in the polygon's metres; no panels under them. */
  covers?: Pt[][]
}
export interface PanelCell {
  row: number
  col: number
  /** Plan-view corners: low-left, low-right, high-right, high-left as seen from the side the panel faces. */
  corners: Pt[]
  /** Share of the shade checks (9 am–3 pm, all seasons) in which something on the roof shades it. */
  shade: number
}
export interface Layout {
  count: number
  orientation: 'portrait' | 'landscape'
  rowPitchM: number
  /** Panel corners in the polygon's own metres. */
  panels: Pt[][]
  cells: PanelCell[]
}

/** Does any obstacle's shadow touch this panel with the sun at `vec`? Treats the roof as level near the obstacle. */
function inShadow(corners: Pt[], obstacles: Obstacle[], vec: [number, number, number], ang: number): boolean {
  if (vec[2] <= 0.05) return false
  // A grid across the panel (at most about 0.6 m apart), so a narrow shadow can't slip between the corners.
  const [c0, c1, , c3] = corners
  const pts = [0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3, 4].map((j) => rot([c0[0] + ((c1[0] - c0[0]) * i + (c3[0] - c0[0]) * j) / 4, c0[1] + ((c1[1] - c0[1]) * i + (c3[1] - c0[1]) * j) / 4], -ang)))
  const step = rot([vec[0] / vec[2], vec[1] / vec[2]], -ang) // plan distance covered per metre of height, towards the sun
  return obstacles.some((o) => {
    if (o.heightM <= 0.3) return false
    const c = rot([o.x, o.y], -ang)
    const [hw, hd] = [o.lengthM / 2, o.widthM / 2]
    return pts.some((p) => {
      for (let z = 0; z <= o.heightM; z += 0.15) if (Math.abs(p[0] + step[0] * z - c[0]) <= hw && Math.abs(p[1] + step[1] * z - c[1]) <= hd) return true
      return false
    })
  })
}
const SHADE_SUNS = (latDeg: number) => SHADE_DAYS.flatMap((d) => SHADE_HOURS.map((h) => sunAt(latDeg, d, h).vec))
function shadeShare(corners: Pt[], obstacles: Obstacle[], blockers: Blocker[], suns: [number, number, number][], ang: number, rise: (p: Pt) => number): number {
  return obstacles.length || blockers.length ? suns.filter((v) => inShadow(corners, obstacles, v, ang) || blocked(corners, blockers, v, rise)).length / suns.length : 0
}
/** Is any part of this panel in the shadow of something on or beside the roof? */
function blocked(corners: Pt[], blockers: Blocker[], vec: [number, number, number], rise: (p: Pt) => number): boolean {
  if (!blockers.length) return false
  const mid: Pt = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2]
  return [...corners, mid].some((p) => hiddenBy(p, rise(p), vec, blockers))
}
/** Height of a point on a sloped face above its eaves. */
const riseOn = (poly: Pt[], aspectDeg: number, slopeDeg: number) => {
  const v = facingVector(aspectDeg)
  const hi = extent(poly, v)[1]
  const t = Math.tan(slopeDeg * RAD)
  return (p: Pt) => t * (hi - p[0] * v[0] - p[1] * v[1])
}
export function panelShaded(s: PlanSection, cell: PanelCell, vec: [number, number, number]): boolean {
  return inShadow(cell.corners, s.obstacles, vec, rowAngle(s.aspectDeg)) || blocked(cell.corners, s.blockers, vec, riseOn(s.poly, s.aspectDeg, s.sloped ? s.tiltDeg : 0))
}
/** How many of the chosen panels something on or beside the roof is shading at one moment. */
export function shadedAt(plan: PlanSection[], chosen: { section: number; cell: PanelCell }[], latDeg: number, day: number, hour: number): number {
  const { vec } = sunAt(latDeg, day, hour)
  return chosen.filter((c) => panelShaded(plan[c.section], c.cell, vec)).length
}

/**
 * Place whole panel rectangles inside a polygon, keeping `setbackM` from
 * every edge and `clearanceM` from every obstacle. Portrait and landscape and
 * a grid of offsets are tried; the most panels wins, then the best centred.
 */
export function fitPanels(poly: Pt[], o: LayoutOptions): Layout {
  const empty: Layout = { count: 0, orientation: 'landscape', rowPitchM: 0, panels: [], cells: [] }
  if (poly.length < 3) return empty
  const ang = o.aspectDeg != null ? rowAngle(o.aspectDeg) : rowAngle(buildingAspects(poly)[0]) + (longestAcross(poly) ? Math.PI / 2 : 0)
  // Work in the plane of the slope: lengths down the slope are longer than they look from above.
  const k = Math.cos(Math.min(75, Math.max(0, o.slopeDeg ?? 0)) * RAD)
  const P = poly.map((p) => rot(p, -ang)).map(([x, y]) => [x, y / k] as Pt)
  const xs = P.map((p) => p[0])
  const ys = P.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const keep = o.clearanceM ?? ROOF_LAYOUT.equipmentClearanceM
  const blocks = (o.obstacles ?? []).map((b) => {
    const [x, y] = rot([b.x, b.y], -ang)
    const [hw, hd] = [b.lengthM / 2 + keep, b.widthM / 2 + keep]
    return [x - hw, x + hw, y / k - hd, y / k + hd] as const
  })
  const { longM, shortM } = moduleSides(o.moduleAreaM2, o.moduleLongM)
  const covers = (o.covers ?? []).map((c) => c.map((p) => rot(p, -ang)).map(([x, y]) => [x, y / k] as Pt))
  const tilt = Math.max(0, o.rackTiltDeg) * RAD
  const elev = Math.max(5, winterNoonElevationDeg(o.latDeg)) * RAD
  const cells = ((maxX - minX) * (maxY - minY)) / o.moduleAreaM2
  const n = cells > 3000 ? 1 : cells > 600 ? 3 : 6
  const steps = Array.from({ length: n }, (_, i) => i / n)
  const mid: Pt = [(minX + maxX) / 2, (minY + maxY) / 2]
  let best: { cells: { row: number; col: number; r: [number, number, number, number] }[]; orientation: Layout['orientation']; pitch: number; off: number } | null = null
  for (const orientation of ['landscape', 'portrait'] as const) {
    const w = (orientation === 'landscape' ? longM : shortM) + ROOF_LAYOUT.moduleGapM
    const depth = orientation === 'landscape' ? shortM : longM
    const planDepth = depth * Math.cos(tilt)
    const pitch = tilt > 0 ? planDepth + (depth * Math.sin(tilt)) / Math.tan(elev) : depth + ROOF_LAYOUT.moduleGapM
    // Rows and columns come in blocks with a path between them.
    const perCol = Math.max(1, Math.floor((ROOF_LAYOUT.blockDepthM + 0.05) / pitch))
    const perRow = Math.max(1, Math.floor((ROOF_LAYOUT.blockWidthM + 0.05) / w))
    const rowGap = Math.max(0, ROOF_LAYOUT.pathM - (pitch - planDepth))
    const fits = (x: number, y: number): [number, number, number, number] | null => {
      const x2 = x + w - ROOF_LAYOUT.moduleGapM
      const y2 = y + planDepth
      if (blocks.some((b) => x < b[1] && x2 > b[0] && y < b[3] && y2 > b[2])) return null
      if (covers.some((c) => overlaps(c, x, y, x2, y2))) return null
      const probe: Pt[] = [[x, y], [x2, y], [x2, y2], [x, y2], [(x + x2) / 2, y], [(x + x2) / 2, y2], [x, (y + y2) / 2], [x2, (y + y2) / 2]]
      if (!probe.every((p) => inside(p, P) && distToEdges(p, P) >= o.setbackM - 1e-9)) return null
      // A notch in the outline must not poke into the panel.
      return P.some((v) => v[0] > x && v[0] < x2 && v[1] > y && v[1] < y2) ? null : [x, y, x2, y2]
    }
    const rowAt = (row: number, y: number, fx: number) => {
      const got: { row: number; col: number; r: [number, number, number, number] }[] = []
      for (let col = 0, x = minX + o.setbackM + fx * w; x + w - ROOF_LAYOUT.moduleGapM <= maxX + 1e-9; col++, x += w + (col % perRow ? 0 : ROOF_LAYOUT.pathM)) {
        const r = fits(x, y)
        if (r) got.push({ row, col, r })
      }
      return got
    }
    const centre = (row: ReturnType<typeof rowAt>, y: number) => {
      // Middle of the face at this height, from the first to the last place a panel can sit.
      const edge = (from: number, to: number, by: number) => { for (let x = from; by > 0 ? x <= to : x >= to; x += by) if (inside([x, y + planDepth / 2], P)) return x; return mid[0] }
      const at = (edge(minX, maxX, 0.1) + edge(maxX, minX, -0.1)) / 2
      return Math.abs((row[0].r[0] + row[row.length - 1].r[2]) / 2 - at)
    }
    const fine = Array.from({ length: 12 }, (_, i) => i / 12)
    for (const fx of o.freeRows ? [0] : steps)
      for (const fy of steps) {
        const got: ReturnType<typeof rowAt> = []
        for (let row = 0, y = minY + o.setbackM + fy * pitch; y + planDepth <= maxY + 1e-9; row++, y += pitch + (row % perCol ? 0 : rowGap)) {
          if (!o.freeRows) got.push(...rowAt(row, y, fx))
          else {
            const tries = fine.map((f) => rowAt(row, y, f)).filter((r) => r.length)
            if (tries.length) got.push(...tries.map((r) => ({ r, off: centre(r, y) })).sort((p, q) => q.r.length - p.r.length || p.off - q.off)[0].r)
          }
        }
        if (!got.length || got.length < (best?.cells.length ?? 0)) continue
        const off = Math.abs(got.reduce((a, c) => a + (c.r[0] + c.r[2]) / 2, 0) / got.length - mid[0]) + Math.abs(got.reduce((a, c) => a + (c.r[1] + c.r[3]) / 2, 0) / got.length - mid[1])
        if (!best || got.length > best.cells.length || off < best.off - 1e-6) best = { cells: got, orientation, pitch, off }
      }
  }
  if (!best) return empty
  const suns = SHADE_SUNS(o.latDeg)
  const rise = o.slopeDeg && o.aspectDeg != null ? riseOn(poly, o.aspectDeg, o.slopeDeg) : () => 0
  const out = best.cells.map(({ row, col, r: [x, y, x2, y2] }) => {
    const corners = ([[x, y * k], [x2, y * k], [x2, y2 * k], [x, y2 * k]] as Pt[]).map((p) => rot(p, ang))
    return { row, col, corners, shade: shadeShare(corners, o.obstacles ?? [], o.blockers ?? [], suns, ang, rise) }
  })
  return { count: out.length, orientation: best.orientation, rowPitchM: best.pitch, panels: out.map((c) => c.corners), cells: out }
}
/** Does a polygon touch this rectangle? */
function overlaps(poly: Pt[], x: number, y: number, x2: number, y2: number): boolean {
  if (poly.some((v) => v[0] > x && v[0] < x2 && v[1] > y && v[1] < y2)) return true
  const box: Pt[] = [[x, y], [x2, y], [x2, y2], [x, y2]]
  if (box.some((p) => inside(p, poly)) || inside([(x + x2) / 2, (y + y2) / 2], poly)) return true
  const side = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  return poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length]
    return box.some((c, j) => {
      const d = box[(j + 1) % 4]
      return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    })
  })
}
/** True when the building's longest side runs across the direction nearest south, i.e. rows along that side need a quarter turn. */
function longestAcross(poly: Pt[]): boolean {
  let best = -1
  let e: Pt = [1, 0]
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L > best) (best = L), (e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L])
  }
  const f = facingVector(buildingAspects(poly)[0])
  return Math.abs(e[0] * f[0] + e[1] * f[1]) > 0.7
}

/**
 * Which `n` of the places that fit would an installer actually use? One tidy
 * block of near-equal rows, close to the middle of the face, clear of shade.
 * Falls back to filling whole rows when the roof is too broken up for a block.
 */
export function chooseCells(cells: PanelCell[], n: number): PanelCell[] {
  if (n >= cells.length) return cells
  if (n <= 0) return []
  const sunny = cells.filter((c) => c.shade <= SHADE_LIMIT)
  const pool = sunny.length >= n ? sunny : cells
  const centre = (c: PanelCell): Pt => [(c.corners[0][0] + c.corners[2][0]) / 2, (c.corners[0][1] + c.corners[2][1]) / 2]
  const mid = cells.reduce<Pt>((a, c) => [a[0] + centre(c)[0] / cells.length, a[1] + centre(c)[1] / cells.length], [0, 0])
  const at = new Map(pool.map((c) => [`${c.row}/${c.col}`, c]))
  const rows = [...new Set(pool.map((c) => c.row))].sort((a, b) => a - b)
  const cols = [...new Set(pool.map((c) => c.col))].sort((a, b) => a - b)
  const side = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const one = cells[0].corners
  const [pw, pd] = [side(one[0], one[1]), side(one[1], one[2])]
  let best: { score: number; pick: PanelCell[] } | null = null
  const [r0, r1, c0, c1] = [rows[0], rows[rows.length - 1], cols[0], cols[cols.length - 1]]
  for (let r = 1; r <= r1 - r0 + 1; r++) {
    const c = Math.ceil(n / r)
    const last = n - (r - 1) * c
    if (last < 1 || c > c1 - c0 + 1) continue
    for (let top = r0; top + r - 1 <= r1; top++)
      for (let left = c0; left + c - 1 <= c1; left++) {
        const pick: PanelCell[] = []
        for (let i = 0; i < r && pick.length < n; i++) {
          const inset = i === r - 1 ? Math.floor((c - last) / 2) : 0
          for (let j = 0; j < (i === r - 1 ? last : c); j++) {
            const cell = at.get(`${top + i}/${left + inset + j}`)
            if (!cell) break
            pick.push(cell)
          }
          if (pick.length !== Math.min(n, (i + 1) * c)) break
        }
        if (pick.length !== n) continue
        const m = pick.reduce<Pt>((a, x) => [a[0] + centre(x)[0] / n, a[1] + centre(x)[1] / n], [0, 0])
        const score = 1.2 * Math.abs(Math.log((c * pw) / (r * pd) / 1.9)) + 0.9 * ((c - last) / c) + 0.12 * side(m, mid)
        if (!best || score < best.score) best = { score, pick }
      }
  }
  if (best) return best.pick
  // Broken-up roof: the fullest rows first, each from its middle out.
  const byRow = rows.map((row) => pool.filter((c) => c.row === row)).sort((a, b) => b.length - a.length || side(centre(a[0]), mid) - side(centre(b[0]), mid))
  return byRow.flatMap((r) => [...r].sort((a, b) => side(centre(a), mid) - side(centre(b), mid))).slice(0, n)
}

// ── Utilisation ──────────────────────────────────────────────────────────
export interface RoofSection {
  /** A map outline (lng/lat ring)… */
  ring?: [number, number][]
  /** …or measured sides of a rectangular section, in metres. */
  lengthM?: number
  widthM?: number
  /** Which way this section's sunny side looks (PVGIS aspect). Omitted: judged from the outline, or south for measurements. */
  aspectDeg?: number
  pitchDeg?: number
  /** What this section is made of, when it differs from the rest. */
  roofType?: RoofType
  /** One slope, two (gable) or four (hip). Omitted: from `sunFacingShare`. */
  shape?: RoofShape
  /** Put panels on every slope, not only the sunniest. */
  allSlopes?: boolean
  /** Height of this section's eaves above the first section's, in metres. */
  levelM?: number
  /** Leave this section clear: it still shades and is drawn, but takes no panels. */
  noPanels?: boolean
}
export type RoofShape = 'one' | 'two' | 'four'
/** A roof item where the visitor put it: metres from the section's own centre (map outlines) or corner (measurements). */
export interface PlacedItem {
  kind: EquipmentKind
  section: number
  x: number
  y: number
  areaM2?: number
}
export function toObstacle(p: PlacedItem): Obstacle {
  const s = EQUIPMENT[p.kind]
  const side = Math.sqrt(Math.max(0, p.areaM2 ?? 0))
  return { kind: p.kind, x: p.x, y: p.y, lengthM: p.kind === 'other' ? side : s.lengthM, widthM: p.kind === 'other' ? side : s.widthM, heightM: s.heightM }
}
export interface RoofUtilInput {
  sections: RoofSection[]
  roofType: RoofType
  latDeg: number
  /** Share of a sloped roof's plan that faces the sun (1 for a single slope or measured sun-facing sections). */
  sunFacingShare?: number
  /** Equipment whose position isn't known: takes panels out by area. */
  equipment: Equipment[]
  /** Equipment placed on the roof: the layout goes round it. */
  placed?: PlacedItem[]
  /** Neighbours and trees (lng/lat rings) and how far their tops stand above the first section's eaves. */
  around?: { ring: [number, number][]; aboveM: number }[]
  setbackM?: number
  moduleAreaM2?: number
  /** Long side of the panel, when the size is known. */
  moduleLongM?: number
  moduleWatts?: number
}
export interface UtilStep {
  id: 'total' | 'equipment' | 'unsuitable' | 'clearance' | 'usable'
  label: string
  m2: number
}
export interface RoofUtilisation {
  steps: UtilStep[]
  usableM2: number
  /** Panels that fit the sunny face(s) after edge clearance and round anything placed. */
  fitted: number
  modules: number
  kwp: number
  orientation: 'portrait' | 'landscape' | 'mixed'
  rowPitchM: number
  /** The roof as laid out, for drawing it. */
  plan: PlanSection[]
}
/** One face that takes panels. A section with panels on several slopes gives several of these. */
export interface PlanSection {
  /** Which roof section it belongs to, and whether it is that section's first face. */
  part: number
  first: boolean
  roofType: RoofType
  shape: RoofShape | 'flat'
  levelM: number
  /** Every slope of the section, for drawing the whole roof. */
  slopes: { poly: Pt[]; aspectDeg: number }[]
  blockers: Blocker[]
  /** Outline in local metres (east, north). */
  poly: Pt[]
  /** Where local (0, 0) is on the map; null for a measured section. */
  origin: { lng: number; lat: number } | null
  /** Which way the panels look (PVGIS aspect) and at what angle to level. */
  aspectDeg: number
  tiltDeg: number
  sloped: boolean
  /** The face the panels go on; the whole outline for a flat roof or a single slope. */
  face: Pt[]
  /** Distance of the ridge along the facing direction; null when there isn't one. */
  ridgeAt: number | null
  obstacles: Obstacle[]
  cells: PanelCell[]
}

/** The panels to draw for a system of `n`: the section facing nearest south fills first. */
export function choosePanels(plan: PlanSection[], n: number): { section: number; cell: PanelCell }[] {
  const order = plan.map((s, section) => ({ s, section })).sort((a, b) => Math.abs(a.s.aspectDeg) - Math.abs(b.s.aspectDeg) || b.s.cells.length - a.s.cells.length)
  const out: { section: number; cell: PanelCell }[] = []
  // Every face's sunny places come before anyone's shady ones.
  for (const shady of [false, true])
    for (const { s, section } of order) for (const cell of chooseCells(s.cells.filter((c) => c.shade > SHADE_LIMIT === shady), n - out.length)) out.push({ section, cell })
  return out
}
/** Places in the sun for most of the working day. */
export const sunnyPlaces = (plan: PlanSection[]) => plan.reduce((a, s) => a + s.cells.filter((c) => c.shade <= SHADE_LIMIT).length, 0)
/** One place on the roof, by name, so a visitor's own choice of panels can be kept. */
export const cellKey = (section: number, c: PanelCell) => `${section}/${c.row}/${c.col}`
/** Exactly the panels the visitor picked; places that no longer exist drop out. */
export function panelsByKey(plan: PlanSection[], keys: string[]): { section: number; cell: PanelCell }[] {
  const want = new Set(keys)
  return plan.flatMap((s, section) => s.cells.filter((c) => want.has(cellKey(section, c))).map((cell) => ({ section, cell })))
}
/** The place on the roof under a point on the map. */
export function cellAt(plan: PlanSection[], lngLat: [number, number]): { section: number; cell: PanelCell } | null {
  for (const [section, s] of plan.entries()) {
    if (!s.origin) continue
    const p = ringInMetres([lngLat], s.origin)[0]
    const cell = s.cells.find((c) => inside(p, c.corners))
    if (cell) return { section, cell }
  }
  return null
}
export const ringOnMap = (corners: Pt[], origin: { lng: number; lat: number }): [number, number][] => [...corners, corners[0]].map((p) => fromLocalMetres(p, origin))

/** Somewhere sensible to first draw an item the visitor says is up there: the side away from the sun, spaced along the edge. */
export function defaultSpot(poly: Pt[], aspectDeg: number, taken: Obstacle[], item: Pick<Obstacle, 'lengthM' | 'widthM'>): Pt {
  const ang = rowAngle(aspectDeg)
  const P = poly.map((p) => rot(p, -ang))
  const xs = P.map((p) => p[0])
  const ys = P.map((p) => p[1])
  const half = Math.max(item.lengthM, item.widthM) / 2
  for (let y = Math.max(...ys) - half - 0.3; y > Math.min(...ys); y -= 0.5)
    for (let x = Math.min(...xs) + half + 0.3; x < Math.max(...xs); x += 0.5) {
      if (!inside([x, y], P) || distToEdges([x, y], P) < half + 0.2) continue
      const p = rot([x, y], ang)
      if (taken.some((t) => Math.hypot(t.x - p[0], t.y - p[1]) < half + Math.max(t.lengthM, t.widthM) / 2 + 0.5)) continue
      return p
    }
  return [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length]
}

const ringInMetres = (ring: [number, number][], o: { lng: number; lat: number }): Pt[] => ring.map(([lng, lat]) => [R * (lng - o.lng) * RAD * Math.cos(o.lat * RAD), R * (lat - o.lat) * RAD])

/** The four faces of a hip roof: each point drains to the nearest side of the building. */
function hipFaces(poly: Pt[], sunnyAspect: number): { poly: Pt[]; aspectDeg: number }[] {
  const sides = [0, 90, -90, 180].map((d) => norm180(sunnyAspect + d)).map((aspectDeg) => ({ aspectDeg, v: facingVector(aspectDeg) }))
  const far = sides.map((s) => extent(poly, s.v)[1])
  return sides.map((s, i) => ({
    aspectDeg: s.aspectDeg,
    poly: sides.reduce((face, o, j) => (j === i ? face : clipHalf(face, [s.v[0] - o.v[0], s.v[1] - o.v[1]], far[i] - far[j])), poly),
  }))
}

function rectPoly(L: number, W: number): Pt[] {
  return [[0, 0], [L, 0], [L, W], [0, W]]
}

export function roofUtilisation(i: RoofUtilInput): CalcResult<RoofUtilisation> {
  const setback = i.setbackM ?? ROOF_LAYOUT.edgeSetbackM
  const moduleAreaM2 = i.moduleAreaM2 ?? SOLAR_DEFAULTS.moduleAreaM2
  const watts = i.moduleWatts ?? SOLAR_DEFAULTS.moduleWatts
  if (!i.sections.length) return refuse('missing_input', ['sections'], 'Choose a roof on the map, draw it, or enter its measurements.')
  if (!(setback >= 0 && setback <= 3)) return refuse('invalid_input', ['setbackM'], 'Edge clearance should be between 0 and 3 m.')
  if (!isPositive(moduleAreaM2) || moduleAreaM2 > 4) return refuse('invalid_input', ['moduleAreaM2'], 'Module area should be about 1.5–3 m².')
  if (!isPositive(watts) || watts > 1000) return refuse('invalid_input', ['moduleWatts'], 'Module wattage should be about 300–700 W.')
  const legacyShare = Math.min(1, Math.max(0, i.sunFacingShare ?? ROOF_LAYOUT.halfRoofShare))

  let total = 0
  let inner = 0
  let fitted = 0
  let pitch = 0
  let faceArea = 0
  let placedArea = 0
  let [flat, gable, hip, several] = [false, false, false, false]
  const orientations = new Set<string>()
  const plan: PlanSection[] = []
  for (const [index, s] of i.sections.entries()) {
    let poly: Pt[]
    let origin: { lng: number; lat: number } | null = null
    if (s.ring && s.ring.length >= 3) {
      const m = toLocalMetres(s.ring)
      poly = m.pts
      origin = m.origin
    } else if (isPositive(s.lengthM) && isPositive(s.widthM)) {
      if (s.lengthM! > 200 || s.widthM! > 200) return refuse('invalid_input', ['sections'], 'A roof section over 200 m long is unlikely — check the measurements.')
      poly = rectPoly(s.lengthM!, s.widthM!)
    } else return refuse('missing_input', ['sections'], 'Enter the length and width of each roof section.')
    const a = polygonArea(poly)
    total += a
    // Edge band: perimeter × setback, less the corners counted twice — for a rectangle exact, otherwise close.
    inner += Math.max(0, a - (perimeter(poly) * setback - 4 * setback * setback))
    const type = s.roofType ?? i.roofType
    const sloped = isSloped(type)
    const share = !sloped || s.shape === 'one' ? 1 : s.shape ? ROOF_LAYOUT.halfRoofShare : legacyShare
    const shape: PlanSection['shape'] = !sloped ? 'flat' : (s.shape ?? (share < 1 ? 'two' : 'one'))
    const rackTiltDeg = sloped ? 0 : SOLAR_DEFAULTS.flatTiltDeg
    const slopeDeg = sloped ? Math.min(60, Math.max(0, s.pitchDeg ?? SOLAR_DEFAULTS.pitchedTiltDeg)) : 0
    // A flat roof's racks sit square to the building, on the side nearest south. A slope faces where it faces.
    const sunny = !origin ? (s.aspectDeg ?? 0) : sloped ? (s.aspectDeg ?? likelyFacing(poly)) : buildingAspects(poly)[0]
    const v = facingVector(sunny)
    const [lo, hi] = extent(poly, v)
    const ridge = shape === 'two' ? hi - share * (hi - lo) : null
    const slopes =
      shape === 'two'
        ? [{ poly: clipHalf(poly, v, ridge!), aspectDeg: sunny }, { poly: clipHalf(poly, [-v[0], -v[1]], -ridge!), aspectDeg: norm180(sunny + 180) }]
        : shape === 'four'
          ? hipFaces(poly, sunny)
          : [{ poly, aspectDeg: sunny }]
    if (shape === 'two') gable = true
    if (shape === 'four') hip = true
    if (!sloped) flat = true
    const obstacles = (i.placed ?? []).filter((p) => p.section === index).map(toObstacle)
    const levelM = s.levelM ?? 0
    const blockers: Blocker[] = !origin
      ? []
      : [
          ...(i.around ?? []).map((b) => ({ poly: ringInMetres(b.ring, origin!), aboveM: b.aboveM - levelM })),
          // A higher part of the same home shades the lower ones.
          ...i.sections.flatMap((o, k) => (k !== index && o.ring ? [{ poly: ringInMetres(o.ring, origin!), aboveM: (o.levelM ?? 0) - levelM }] : [])),
        ].filter((b) => b.aboveM > 0.2)
    const used = s.allSlopes && !s.noPanels ? slopes : slopes.slice(0, 1)
    // Where two parts overlap, the higher one is on top; on the same level, the one added later.
    const covers = !origin ? [] : i.sections.flatMap((o, k) => (k !== index && o.ring && ((o.levelM ?? 0) > levelM || ((o.levelM ?? 0) === levelM && k > index)) ? [ringInMetres(o.ring, origin!)] : []))
    if (used.length > 1) several = true
    used.forEach(({ poly: face, aspectDeg }, n) => {
      if (!s.noPanels) faceArea += polygonArea(face)
      for (const o of obstacles) if (inside([o.x, o.y], face)) placedArea += (o.lengthM + 2 * ROOF_LAYOUT.equipmentClearanceM) * (o.widthM + 2 * ROOF_LAYOUT.equipmentClearanceM)
      const lay: Layout = s.noPanels ? { count: 0, orientation: 'landscape', rowPitchM: 0, panels: [], cells: [] } : fitPanels(face, { moduleAreaM2, moduleLongM: i.moduleLongM, covers, setbackM: setback, rackTiltDeg, latDeg: i.latDeg, aspectDeg, slopeDeg, obstacles, blockers, freeRows: shape === 'four' })
      fitted += lay.count
      if (lay.count) orientations.add(lay.orientation), (pitch = Math.max(pitch, sloped ? 0 : lay.rowPitchM))
      plan.push({ part: index, first: n === 0, roofType: type, shape, levelM, slopes, blockers, poly, origin, aspectDeg, tiltDeg: sloped ? slopeDeg : rackTiltDeg, sloped, face, ridgeAt: ridge == null ? null : n ? -ridge : ridge, obstacles, cells: lay.cells })
    })
  }
  if (total > 50_000) return refuse('invalid_input', ['sections'], 'That outline is larger than any single roof — redraw it around one building.')

  const loose = equipmentAreaM2(i.equipment)
  const equipment = loose + placedArea
  const faceShare = total > 0 ? faceArea / total : 1
  const edge = total - inner
  const clearance = edge * faceShare
  const unsuitable = (total - edge) * (1 - faceShare)
  const usable = Math.max(0, total - equipment - unsuitable - clearance)
  // Equipment without a position takes panels out by area; placed equipment already shaped the layout.
  const displaced = loose > 0 ? Math.ceil(loose / moduleAreaM2) : 0
  const modules = Math.max(0, fitted - displaced)

  const side = moduleSides(moduleAreaM2, i.moduleLongM)
  const assumptions: Assumption[] = [
    { id: 'roof.setback', description: `${setback} m kept clear along every roof edge.`, value: setback, unit: 'm' },
    { id: 'roof.paths', description: `A ${ROOF_LAYOUT.pathM} m path after every ${ROOF_LAYOUT.blockDepthM} m of panels up the roof and ${ROOF_LAYOUT.blockWidthM} m along it, so every panel can be reached. Our planning allowance; the installer sets the final spacing.`, value: ROOF_LAYOUT.pathM, unit: 'm' },
    { id: 'roof.module', description: `Panels of about ${side.longM.toFixed(2)} × ${side.shortM.toFixed(2)} m (${moduleAreaM2} m², ${watts} W), set out one by one on the roof.`, value: watts, unit: 'W' },
  ]
  if (flat)
    assumptions.push({ id: 'roof.row_spacing', description: `Flat roof: panels racked at ${SOLAR_DEFAULTS.flatTiltDeg}°, square to the building on the side nearest south, with rows spaced ${pitch.toFixed(2)} m apart so they don’t shade each other at noon on the shortest day.`, value: pitch, unit: 'm' })
  if (gable) assumptions.push({ id: 'roof.sun_share', description: `Two slopes: one ridge across the middle, with panels on ${several ? 'both sides' : 'the sunnier side'}.`, value: ROOF_LAYOUT.halfRoofShare })
  if (hip) assumptions.push({ id: 'roof.hip', description: `Four slopes of equal pitch meeting at the top, with panels on ${several ? 'every slope they fit' : 'the slope you picked'}.` })
  if (placedArea > 0)
    assumptions.push({ id: 'roof.placed', description: `Panels go round what you placed on the roof, with ${ROOF_LAYOUT.equipmentClearanceM} m to walk round each item (typical sizes).`, value: placedArea, unit: 'm²' })
  if (loose > 0)
    assumptions.push({ id: 'roof.equipment', description: `Rooftop equipment uses about ${Math.round(loose)} m² including ${ROOF_LAYOUT.equipmentClearanceM} m access around each item (typical sizes) and displaces ${displaced} panel${displaced === 1 ? '' : 's'}.`, value: loose, unit: 'm²' })
  const warnings: string[] = []
  const shaded = plan.reduce((a, p) => a + p.cells.filter((c) => c.shade > SHADE_LIMIT).length, 0)
  if (shaded) warnings.push(`${shaded} of the places that fit are in shadow for part of the day. We use those last.`)
  if (modules < 1) warnings.push('After clearances and equipment there’s no room for a whole panel.')

  return {
    ok: true,
    value: {
      steps: [
        { id: 'total', label: 'Total roof (plan view)', m2: total },
        { id: 'equipment', label: 'Tanks, AC units and other equipment', m2: equipment },
        { id: 'unsuitable', label: 'Faces away from the sun', m2: unsuitable },
        { id: 'clearance', label: 'Edge clearance', m2: clearance },
        { id: 'usable', label: 'Usable for panels', m2: usable },
      ],
      usableM2: usable,
      fitted,
      modules,
      kwp: (modules * watts) / 1000,
      orientation: orientations.size > 1 ? 'mixed' : ((orientations.values().next().value as 'portrait' | 'landscape' | undefined) ?? 'landscape'),
      rowPitchM: pitch,
      plan,
    },
    basis: 'assumed',
    assumptions,
    warnings,
  }
}

/**
 * One specific yield for a roof whose sections face different ways:
 * each section's PVGIS yield weighted by its share of the panels (or area).
 * Year-to-year spread is weighted the same way (sections see the same weather).
 */
export function combineYields(parts: { y: SpecificYield; weight: number }[]): SpecificYield | null {
  const ok = parts.filter((p) => p.weight > 0)
  const W = ok.reduce((a, p) => a + p.weight, 0)
  if (!ok.length || !(W > 0)) return null
  if (ok.length === 1) return ok[0].y
  const avg = (f: (y: SpecificYield) => number) => ok.reduce((a, p) => a + f(p.y) * p.weight, 0) / W
  const main = ok.reduce((a, p) => (p.weight > a.weight ? p : a), ok[0]).y
  return {
    annual: avg((y) => y.annual),
    annualSd: ok.every((p) => p.y.annualSd != null) ? avg((y) => y.annualSd!) : null,
    monthly: main.monthly.map((_, m) => avg((y) => y.monthly[m])),
    tiltDeg: main.tiltDeg,
    aspectDeg: main.aspectDeg,
    lossPct: main.lossPct,
    source: main.source,
  }
}
