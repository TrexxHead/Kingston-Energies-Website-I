import { type CalcResult, type Assumption, refuse, isPositive } from './result'
import { type RoofType, type SpecificYield, isSloped, SOLAR_DEFAULTS, ROOF_LABEL } from './solar'

/**
 * Roof utilisation and panel layout (audit §11.3).
 *
 * Replaces "usable share × area ÷ panel area" with two honest steps:
 *  1. a breakdown the visitor can follow — total → rooftop equipment →
 *     faces away from the sun → edge clearance → usable area;
 *  2. a layout that places real panel rectangles inside the outline
 *     (after the edge clearance), in rows along the building's longest
 *     side, with row spacing for tilted racks on flat roofs.
 * Equipment positions aren't known, so equipment removes panels by area.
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

export type EquipmentKind = 'water_tank' | 'ac_unit' | 'solar_heater' | 'existing_panel' | 'dish' | 'other'
/** Typical footprints — assumptions, shown with the figure. "Other" takes the visitor's own area. */
export const EQUIPMENT: Record<EquipmentKind, { label: string; lengthM: number; widthM: number }> = {
  water_tank: { label: 'Water tank', lengthM: 1.6, widthM: 1.6 },
  ac_unit: { label: 'AC outdoor unit', lengthM: 0.9, widthM: 0.4 },
  solar_heater: { label: 'Solar water heater', lengthM: 2, widthM: 1.6 },
  existing_panel: { label: 'Existing solar panel', lengthM: 1.72, widthM: 1.13 },
  dish: { label: 'Satellite dish or aerial', lengthM: 1, widthM: 1 },
  other: { label: 'Something else', lengthM: 0, widthM: 0 },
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

export interface LayoutOptions {
  moduleAreaM2: number
  setbackM: number
  /** Racked tilt on a flat roof (rows need spacing); 0 for panels flush on a slope. */
  rackTiltDeg: number
  latDeg: number
}
export interface Layout {
  count: number
  orientation: 'portrait' | 'landscape'
  rowPitchM: number
  /** Panel corners in the polygon's own metres. */
  panels: Pt[][]
}

/**
 * Place whole panel rectangles inside a polygon, keeping `setbackM` from
 * every edge. Rows run along the longest side; portrait and landscape and a
 * few grid offsets are tried and the best kept.
 */
export function fitPanels(poly: Pt[], o: LayoutOptions): Layout {
  const empty: Layout = { count: 0, orientation: 'landscape', rowPitchM: 0, panels: [] }
  if (poly.length < 3) return empty
  // Longest edge sets the row direction.
  let ang = 0
  let longest = -1
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L > longest) (longest = L), (ang = Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  const P = poly.map((p) => rot(p, -ang))
  const xs = P.map((p) => p[0])
  const ys = P.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const { longM, shortM } = moduleSides(o.moduleAreaM2)
  const tilt = Math.max(0, o.rackTiltDeg) * RAD
  const elev = Math.max(5, winterNoonElevationDeg(o.latDeg)) * RAD
  const cells = ((maxX - minX) * (maxY - minY)) / o.moduleAreaM2
  const steps = cells > 3000 ? [0] : [0, 1 / 3, 2 / 3]
  let best = empty
  for (const orientation of ['landscape', 'portrait'] as const) {
    const w = (orientation === 'landscape' ? longM : shortM) + ROOF_LAYOUT.moduleGapM
    const depth = orientation === 'landscape' ? shortM : longM
    const planDepth = depth * Math.cos(tilt)
    const pitch = tilt > 0 ? planDepth + (depth * Math.sin(tilt)) / Math.tan(elev) : depth + ROOF_LAYOUT.moduleGapM
    for (const fx of steps)
      for (const fy of steps) {
        const panels: Pt[][] = []
        for (let y = minY + o.setbackM + fy * pitch; y + planDepth <= maxY + 1e-9; y += pitch)
          for (let x = minX + o.setbackM + fx * w; x + w - ROOF_LAYOUT.moduleGapM <= maxX + 1e-9; x += w) {
            const x2 = x + w - ROOF_LAYOUT.moduleGapM
            const y2 = y + planDepth
            const probe: Pt[] = [[x, y], [x2, y], [x2, y2], [x, y2], [(x + x2) / 2, y], [(x + x2) / 2, y2], [x, (y + y2) / 2], [x2, (y + y2) / 2]]
            if (!probe.every((p) => inside(p, P) && distToEdges(p, P) >= o.setbackM - 1e-9)) continue
            // A notch in the outline must not poke into the panel.
            if (P.some((v) => v[0] > x && v[0] < x2 && v[1] > y && v[1] < y2)) continue
            panels.push(probe.slice(0, 4))
          }
        if (panels.length > best.count) best = { count: panels.length, orientation, rowPitchM: pitch, panels }
      }
  }
  return { ...best, panels: best.panels.map((r) => r.map((p) => rot(p, ang))) }
}

// ── Utilisation ──────────────────────────────────────────────────────────
export interface RoofSection {
  /** A map outline (lng/lat ring)… */
  ring?: [number, number][]
  /** …or measured sides of a rectangular section, in metres. */
  lengthM?: number
  widthM?: number
}
export interface RoofUtilInput {
  sections: RoofSection[]
  roofType: RoofType
  latDeg: number
  /** Share of a sloped roof's plan that faces the sun (1 for a single slope or measured sun-facing sections). */
  sunFacingShare?: number
  equipment: Equipment[]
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
  /** Panels that fit the outline(s) after edge clearance, before faces and equipment are allowed for. */
  fitted: number
  modules: number
  kwp: number
  orientation: 'portrait' | 'landscape' | 'mixed'
  rowPitchM: number
  /** Panel corners as lng/lat for map sections (for drawing the layout). */
  panelRings: [number, number][][]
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
  const orientations = new Set<string>()
  const panelRings: [number, number][][] = []
  for (const s of i.sections) {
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
    const lay = fitPanels(poly, { moduleAreaM2, setbackM: setback, rackTiltDeg, latDeg: i.latDeg })
    fitted += lay.count
    if (lay.count) orientations.add(lay.orientation), (pitch = Math.max(pitch, lay.rowPitchM))
    if (origin) for (const p of lay.panels) panelRings.push([...p, p[0]].map((q) => fromLocalMetres(q, origin!)))
  }
  if (total > 50_000) return refuse('invalid_input', ['sections'], 'That outline is larger than any single roof — redraw it around one building.')

  const equipment = equipmentAreaM2(i.equipment)
  const edge = total - inner
  const clearance = edge * share
  const unsuitable = (total - edge) * (1 - share)
  const usable = Math.max(0, total - equipment - unsuitable - clearance)
  // Equipment positions aren't known: it takes panels out by area.
  const displaced = equipment > 0 ? Math.ceil(equipment / moduleAreaM2) : 0
  const modules = Math.max(0, Math.floor(fitted * share) - displaced)

  const assumptions: Assumption[] = [
    { id: 'roof.setback', description: `${setback} m kept clear along every roof edge.`, value: setback, unit: 'm' },
    { id: 'roof.module', description: `Panels of about ${moduleSides(moduleAreaM2).longM.toFixed(2)} × ${moduleSides(moduleAreaM2).shortM.toFixed(2)} m (${moduleAreaM2} m², ${watts} W), in rows along the building’s longest side.`, value: watts, unit: 'W' },
  ]
  if (!sloped)
    assumptions.push({ id: 'roof.row_spacing', description: `Flat roof: panels racked at ${rackTiltDeg}° with rows spaced ${pitch.toFixed(2)} m apart so they don’t shade each other at noon on the shortest day.`, value: pitch, unit: 'm' })
  if (sloped && share < 1)
    assumptions.push({ id: 'roof.sun_share', description: `${Math.round(share * 100)}% of the ${ROOF_LABEL[i.roofType].toLowerCase()} roof faces the sun (a gable or hip roof is about half). Tell us if it’s a single slope.`, value: share })
  if (equipment > 0)
    assumptions.push({ id: 'roof.equipment', description: `Rooftop equipment uses about ${Math.round(equipment)} m² including ${ROOF_LAYOUT.equipmentClearanceM} m access around each item (typical sizes) and displaces ${displaced} panel${displaced === 1 ? '' : 's'}.`, value: equipment, unit: 'm²' })
  const warnings: string[] = []
  if (sloped) warnings.push('Measured on the plan view; a sloped face is a little larger than its plan, so this errs low.')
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
      panelRings,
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
