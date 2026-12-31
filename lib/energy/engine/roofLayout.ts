import { type CalcResult, type Assumption, refuse, isPositive } from './result'
import { type RoofType, type SpecificYield, isSloped, SOLAR_DEFAULTS, ROOF_LABEL } from './solar'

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
  equipmentClearanceM: 0.5,
  /** Long side ÷ short side of a typical residential panel (~1.72 × 1.13 m for 1.95 m²). */
  moduleAspect: 1.52,
  /** A gable or hip roof: about half its plan faces the sun. */
  halfRoofShare: 0.5,
  /** Gap between neighbouring panels on the same rail (clamps). */
  moduleGapM: 0.02,
} as const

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
function inside(p: Pt, poly: Pt[]): boolean {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
function distToEdges(p: Pt, poly: Pt[]): number {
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

export function moduleSides(moduleAreaM2: number): { longM: number; shortM: number } {
  const longM = Math.sqrt(moduleAreaM2 * ROOF_LAYOUT.moduleAspect)
  return { longM, shortM: moduleAreaM2 / longM }
}

/** Sun height at solar noon on the shortest day — the usual rule for spacing tilted rows so they don't shade each other. */
export function winterNoonElevationDeg(latDeg: number): number {
  return 90 - Math.abs(latDeg) - 23.44
}

/** Unit vector (east, north) a face with this PVGIS aspect looks towards: 0 = south, 90 = west, −90 = east. */
export const facingVector = (aspectDeg: number): Pt => [-Math.sin(aspectDeg * RAD), -Math.cos(aspectDeg * RAD)]
/** Rotation of the panel rows for a face: rows run across the slope and "up" in the turned frame is away from the sun side. */
const rowAngle = (aspectDeg: number) => -aspectDeg * RAD
const norm180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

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
function extent(poly: Pt[], v: Pt): [number, number] {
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
function clipHalf(poly: Pt[], v: Pt, at: number): Pt[] {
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
  clearanceM?: number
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
function shadeShare(corners: Pt[], obstacles: Obstacle[], suns: [number, number, number][], ang: number): number {
  return obstacles.length ? suns.filter((v) => inShadow(corners, obstacles, v, ang)).length / suns.length : 0
}
/** How many of the chosen panels something on the roof is shading at one moment. */
export function shadedAt(plan: PlanSection[], chosen: { section: number; cell: PanelCell }[], latDeg: number, day: number, hour: number): number {
  const { vec } = sunAt(latDeg, day, hour)
  return chosen.filter((c) => inShadow(c.cell.corners, plan[c.section].obstacles, vec, rowAngle(plan[c.section].aspectDeg))).length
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
  const { longM, shortM } = moduleSides(o.moduleAreaM2)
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
    for (const fx of steps)
      for (const fy of steps) {
        const got: { row: number; col: number; r: [number, number, number, number] }[] = []
        for (let row = 0, y = minY + o.setbackM + fy * pitch; y + planDepth <= maxY + 1e-9; y += pitch, row++)
          for (let col = 0, x = minX + o.setbackM + fx * w; x + w - ROOF_LAYOUT.moduleGapM <= maxX + 1e-9; x += w, col++) {
            const x2 = x + w - ROOF_LAYOUT.moduleGapM
            const y2 = y + planDepth
            if (blocks.some((b) => x < b[1] && x2 > b[0] && y < b[3] && y2 > b[2])) continue
            const probe: Pt[] = [[x, y], [x2, y], [x2, y2], [x, y2], [(x + x2) / 2, y], [(x + x2) / 2, y2], [x, (y + y2) / 2], [x2, (y + y2) / 2]]
            if (!probe.every((p) => inside(p, P) && distToEdges(p, P) >= o.setbackM - 1e-9)) continue
            // A notch in the outline must not poke into the panel.
            if (P.some((v) => v[0] > x && v[0] < x2 && v[1] > y && v[1] < y2)) continue
            got.push({ row, col, r: [x, y, x2, y2] })
          }
        if (!got.length || got.length < (best?.cells.length ?? 0)) continue
        const off = Math.abs(got.reduce((a, c) => a + (c.r[0] + c.r[2]) / 2, 0) / got.length - mid[0]) + Math.abs(got.reduce((a, c) => a + (c.r[1] + c.r[3]) / 2, 0) / got.length - mid[1])
        if (!best || got.length > best.cells.length || off < best.off - 1e-6) best = { cells: got, orientation, pitch, off }
      }
  }
  if (!best) return empty
  const suns = SHADE_SUNS(o.latDeg)
  const out = best.cells.map(({ row, col, r: [x, y, x2, y2] }) => {
    const corners = ([[x, y * k], [x2, y * k], [x2, y2 * k], [x, y2 * k]] as Pt[]).map((p) => rot(p, ang))
    return { row, col, corners, shade: shadeShare(corners, o.obstacles ?? [], suns, ang) }
  })
  return { count: out.length, orientation: best.orientation, rowPitchM: best.pitch, panels: out.map((c) => c.corners), cells: out }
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
}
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
  setbackM?: number
  moduleAreaM2?: number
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
export interface PlanSection {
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
  for (const { s, section } of order) for (const cell of chooseCells(s.cells, n - out.length)) out.push({ section, cell })
  return out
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
  const sloped = isSloped(i.roofType)
  const share = sloped ? Math.min(1, Math.max(0, i.sunFacingShare ?? ROOF_LAYOUT.halfRoofShare)) : 1
  const rackTiltDeg = sloped ? 0 : SOLAR_DEFAULTS.flatTiltDeg

  let total = 0
  let inner = 0
  let fitted = 0
  let pitch = 0
  let faceArea = 0
  let placedArea = 0
  let split = false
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
    // A flat roof's racks sit square to the building, on the side nearest south. A slope faces where it faces.
    const aspectDeg = !origin ? (s.aspectDeg ?? 0) : sloped ? (s.aspectDeg ?? likelyFacing(poly)) : buildingAspects(poly)[0]
    const v = facingVector(aspectDeg)
    const [lo, hi] = extent(poly, v)
    const ridgeAt = sloped && share < 1 ? hi - share * (hi - lo) : null
    const face = ridgeAt == null ? poly : clipHalf(poly, v, ridgeAt)
    if (ridgeAt != null) split = true
    faceArea += polygonArea(face)
    const slopeDeg = sloped ? Math.min(60, Math.max(0, s.pitchDeg ?? SOLAR_DEFAULTS.pitchedTiltDeg)) : 0
    const obstacles = (i.placed ?? []).filter((p) => p.section === index).map(toObstacle)
    for (const o of obstacles) if (inside([o.x, o.y], face)) placedArea += (o.lengthM + 2 * ROOF_LAYOUT.equipmentClearanceM) * (o.widthM + 2 * ROOF_LAYOUT.equipmentClearanceM)
    const lay = fitPanels(face, { moduleAreaM2, setbackM: setback, rackTiltDeg, latDeg: i.latDeg, aspectDeg, slopeDeg, obstacles })
    fitted += lay.count
    if (lay.count) orientations.add(lay.orientation), (pitch = Math.max(pitch, lay.rowPitchM))
    plan.push({ poly, origin, aspectDeg, tiltDeg: sloped ? slopeDeg : rackTiltDeg, sloped, face, ridgeAt, obstacles, cells: lay.cells })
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

  const assumptions: Assumption[] = [
    { id: 'roof.setback', description: `${setback} m kept clear along every roof edge.`, value: setback, unit: 'm' },
    { id: 'roof.module', description: `Panels of about ${moduleSides(moduleAreaM2).longM.toFixed(2)} × ${moduleSides(moduleAreaM2).shortM.toFixed(2)} m (${moduleAreaM2} m², ${watts} W), set out one by one on the roof.`, value: watts, unit: 'W' },
  ]
  if (!sloped)
    assumptions.push({ id: 'roof.row_spacing', description: `Flat roof: panels racked at ${rackTiltDeg}°, square to the building on the side nearest south, with rows spaced ${pitch.toFixed(2)} m apart so they don’t shade each other at noon on the shortest day.`, value: pitch, unit: 'm' })
  if (split)
    assumptions.push({ id: 'roof.sun_share', description: `One ridge across the middle of the ${ROOF_LABEL[i.roofType].toLowerCase()} roof, with panels only on the sunnier side. Tell us if it’s a single slope.`, value: share })
  if (placedArea > 0)
    assumptions.push({ id: 'roof.placed', description: `Panels go round what you placed on the roof, with ${ROOF_LAYOUT.equipmentClearanceM} m to walk round each item (typical sizes).`, value: placedArea, unit: 'm²' })
  if (loose > 0)
    assumptions.push({ id: 'roof.equipment', description: `Rooftop equipment uses about ${Math.round(loose)} m² including ${ROOF_LAYOUT.equipmentClearanceM} m access around each item (typical sizes) and displaces ${displaced} panel${displaced === 1 ? '' : 's'}.`, value: loose, unit: 'm²' })
  const warnings: string[] = []
  const shaded = plan.reduce((a, p) => a + p.cells.filter((c) => c.shade > SHADE_LIMIT).length, 0)
  if (shaded) warnings.push(`${shaded} of the places that fit sit in the shadow of something on the roof for part of the day. We use those last; the output figure doesn’t include shade.`)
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
