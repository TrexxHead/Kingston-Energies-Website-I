'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { inside, facingVector, sunAt, type Obstacle, type PanelCell, type PlanSection, type Pt } from '@/lib/energy/engine/roofLayout'
import type { Neighbour } from '@/lib/energy/engine/surroundings'
import type { Tree } from './tree'
import type { RoofType } from '@/lib/energy/engine/solar'

/**
 * The visitor's own roof in 3D, built only from what is known: their outline,
 * the slopes and levels they gave, every panel at its real size where the
 * layout engine put it, their neighbours' real outlines, the slope of the
 * land, and shadows from where the sun stands over that spot. Buildings are
 * plain blocks; a neighbour whose height nobody gave stays flat on the ground.
 * One unit is one metre; x east, y up, −z north.
 */
export type Picked = { kind: 'item'; section: number; index: number } | { kind: 'tree'; index: number } | { kind: 'near'; id: string }
export const TREE_R = 2.5
export interface SceneProps {
  plan: PlanSection[]
  chosen: { section: number; cell: PanelCell }[]
  near: Neighbour[]
  /** Height above the main roof's eaves, for the neighbours the visitor told us about. */
  heights: Record<string, number>
  trees: Tree[]
  /** Rise per metre to the east and north. */
  slope: Pt
  latDeg: number
  day: number
  hour: number
  view: 'angle' | 'top'
  zoom: number
  /** Dragging an item reports its new place in the section's metres. */
  onMove: (section: number, index: number, x: number, y: number) => void
  onMoveTree: (index: number, lng: number, lat: number) => void
  selected: Picked | null
  onSelect: (s: Picked | null) => void
  onFail: () => void
  /** Panels are being added and removed: free places show, and a tap reports which one. */
  spots: boolean
  onSpot: (section: number, cell: PanelCell) => void
}

const WALL = 3
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Where each section sits in the scene: map sections keep their true positions; typed-in ones stand side by side. */
function offsets(plan: PlanSection[]): Pt[] {
  const first = plan.find((s) => s.origin)?.origin
  let x = 0
  const typed = new Map<number, Pt>()
  return plan.map((s) => {
    if (typed.has(s.part)) return typed.get(s.part)!
    if (s.origin && first) {
      const k = (6_371_008.8 * Math.PI) / 180
      return [(s.origin.lng - first.lng) * k * Math.cos((first.lat * Math.PI) / 180), (s.origin.lat - first.lat) * k]
    }
    const w = Math.max(...s.poly.map((p) => p[0]))
    const at: Pt = [x, 0]
    typed.set(s.part, at)
    x += w + 2
    return at
  })
}

/** Height of the roof surface at a point of a section. */
function heightAt(s: PlanSection): (p: Pt) => number {
  const base = WALL + s.levelM
  if (!s.sloped) return () => base
  const pitch = Math.tan((s.tiltDeg * Math.PI) / 180)
  if (s.shape === 'four') {
    const sides = s.slopes.map((f) => { const u = facingVector(f.aspectDeg); return { u, far: Math.max(...s.poly.map((q) => q[0] * u[0] + q[1] * u[1])) } })
    return (p) => base + pitch * Math.min(...sides.map(({ u, far }) => far - p[0] * u[0] - p[1] * u[1]))
  }
  const v = facingVector(s.aspectDeg)
  const along = (p: Pt) => p[0] * v[0] + p[1] * v[1]
  const all = s.poly.map(along)
  const [lo, hi] = [Math.min(...all), Math.max(...all)]
  const ridge = s.ridgeAt ?? lo
  return (p) => base + pitch * (hi - ridge) - pitch * Math.abs(along(p) - ridge)
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, colour = true) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new THREE.CanvasTexture(el)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (colour) t.colorSpace = THREE.SRGBColorSpace
  return t
}
/** Repeatable speckle, so the surface doesn't change between redraws. */
function speckle(c: CanvasRenderingContext2D, w: number, h: number, n: number, light: string, dark: string) {
  let seed = 7
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() > 0.5 ? light : dark
    const s = 1 + r() * 5
    c.fillRect(r() * w, r() * h, s, s)
  }
}
const surfaces: Record<RoofType, { tex: () => THREE.Texture; metres: number; rough: number; metal: number }> = {
  flat: {
    metres: 4, rough: 0.95, metal: 0,
    tex: () => canvasTexture(512, 512, (c) => {
      c.fillStyle = '#c9c7bf'; c.fillRect(0, 0, 512, 512)
      speckle(c, 512, 512, 2600, 'rgba(255,255,255,.10)', 'rgba(70,68,60,.09)')
      for (const [x, y, r] of [[120, 160, 130], [380, 330, 160], [250, 460, 90]]) {
        const g = c.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, 'rgba(90,86,74,.13)'); g.addColorStop(1, 'rgba(90,86,74,0)')
        c.fillStyle = g; c.fillRect(0, 0, 512, 512)
      }
    }),
  },
  zinc: {
    metres: 1.216, rough: 0.42, metal: 0.55, // sixteen 76 mm corrugations
    tex: () => canvasTexture(512, 64, (c) => {
      for (let x = 0; x < 512; x++) {
        const k = 0.5 + 0.5 * Math.cos((x / 32) * 2 * Math.PI)
        const v = Math.round(148 + 74 * k)
        c.fillStyle = `rgb(${v},${v + 4},${v + 7})`; c.fillRect(x, 0, 1, 64)
      }
    }),
  },
  pitched: {
    metres: 2, rough: 0.92, metal: 0,
    tex: () => canvasTexture(512, 512, (c) => {
      c.fillStyle = '#6d5a50'; c.fillRect(0, 0, 512, 512)
      const tones = ['#75615a', '#665249', '#7d675b', '#5f4d45', '#705c51']
      for (let row = 0; row < 14; row++)
        for (let i = -1; i < 7; i++) {
          c.fillStyle = tones[(row * 3 + i * 5 + 20) % 5]
          c.fillRect(i * 80 + (row % 2) * 40 + 1, (row * 512) / 14 + 3, 78, 512 / 14 - 3)
        }
      speckle(c, 512, 512, 3000, 'rgba(255,240,225,.10)', 'rgba(20,12,8,.16)')
      c.fillStyle = 'rgba(15,8,5,.5)'
      for (let row = 0; row < 14; row++) c.fillRect(0, (row * 512) / 14, 512, 3)
    }),
  },
}
/** A modern half-cut mono panel, short side across: 6 × 24 cells with fine wires and a gap half way. */
const panelTexture = () =>
  canvasTexture(576, 880, (c) => {
    c.fillStyle = '#c4c9cd'; c.fillRect(0, 0, 576, 880) // the back sheet shows as thin light lines
    const [mx, my, cw] = [10, 10, 556 / 6]
    const ch = (860 - 14) / 24
    for (let r = 0; r < 24; r++)
      for (let k = 0; k < 6; k++) {
        const x = mx + k * cw + 1.2
        const y = my + r * ch + (r > 11 ? 14 : 0) + 1
        const g = c.createLinearGradient(x, y, x + cw, y + ch)
        g.addColorStop(0, '#142440'); g.addColorStop(1, '#0c1830')
        c.fillStyle = g; c.fillRect(x, y, cw - 2.4, ch - 2)
        c.fillStyle = 'rgba(176,190,205,.28)'
        for (let b = 1; b < 9; b++) c.fillRect(x + (b * cw) / 9, y, 0.9, ch - 2)
      }
  })

/** A flat polygon raised to the roof surface, textured in metres with the pattern running down the slope. */
function surface(poly: Pt[], h: (p: Pt) => number, aspectDeg: number, metres: number, lift = 0): THREE.BufferGeometry {
  const pts = poly.filter((p, i) => { const q = poly[(i + 1) % poly.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6 })
  const tris = THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), [])
  const v = facingVector(aspectDeg)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p[0], h(p) + lift, -p[1]]), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap((p) => [(p[0] * v[1] - p[1] * v[0]) / metres, (p[0] * v[0] + p[1] * v[1]) / metres]), 2))
  // Every triangle must face up, or the surface shades itself.
  g.setIndex(tris.flatMap(([i, j, k]) => {
    const [a, b, c] = [pts[i], pts[j], pts[k]]
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [i, j, k] : [i, k, j]
  }))
  g.computeVertexNormals()
  return g
}
/** Vertical faces round an outline, from `from(p)` up to `to(p)`. */
function skirt(poly: Pt[], from: (p: Pt) => number, to: (p: Pt) => number): THREE.BufferGeometry {
  const pos: number[] = []
  const ccw = poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0) > 0
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = ccw ? [poly[i], poly[(i + 1) % poly.length]] : [poly[(i + 1) % poly.length], poly[i]]
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue
    const [a0, a1, b0, b1] = [V(a[0], from(a), -a[1]), V(a[0], to(a), -a[1]), V(b[0], from(b), -b[1]), V(b[0], to(b), -b[1])]
    for (const p of [a0, b0, b1, a0, b1, a1]) pos.push(p.x, p.y, p.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
/** The outline with a point added wherever an edge crosses the ridge, so gable ends come to a peak. */
function withRidge(s: PlanSection): Pt[] {
  if (s.ridgeAt == null) return s.poly
  const v = facingVector(s.aspectDeg)
  const d = (p: Pt) => p[0] * v[0] + p[1] * v[1] - s.ridgeAt!
  return s.poly.flatMap((a, i) => {
    const b = s.poly[(i + 1) % s.poly.length]
    const [x, y] = [d(a), d(b)]
    if (x * y >= 0) return [a]
    const t = x / (x - y)
    return [a, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] as Pt]
  })
}

function itemMesh(o: Obstacle): THREE.Group {
  const g = new THREE.Group()
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    g.add(m)
    return m
  }
  const std = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  if (o.kind === 'water_tank') {
    // The ribbed black plastic tank found on most Jamaican roofs.
    const r = o.lengthM / 2
    const prof: THREE.Vector2[] = [new THREE.Vector2(0, 0)]
    for (let i = 0; i <= 28; i++) prof.push(new THREE.Vector2(r - (i % 7 === 0 ? 0.05 : 0), (i / 28) * (o.heightM - 0.35)))
    prof.push(new THREE.Vector2(r * 0.8, o.heightM - 0.18), new THREE.Vector2(r * 0.36, o.heightM - 0.08), new THREE.Vector2(r * 0.34, o.heightM), new THREE.Vector2(0, o.heightM))
    add(new THREE.LatheGeometry(prof, 40), std('#1d1f21', 0.55))
  } else if (o.kind === 'ac_unit') {
    add(new THREE.BoxGeometry(o.lengthM, o.heightM, o.widthM), std('#e8e8e3', 0.6), 0, o.heightM / 2 + 0.06)
    const fan = add(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 28), std('#3a3d40', 0.6), -0.12, o.heightM / 2 + 0.06, o.widthM / 2 + 0.01)
    fan.rotation.x = Math.PI / 2
  } else if (o.kind === 'solar_heater') {
    const plate = add(new THREE.BoxGeometry(o.lengthM - 0.1, 0.08, o.widthM - 0.4), new THREE.MeshPhysicalMaterial({ color: '#10151d', roughness: 0.2, clearcoat: 1 }), 0, 0.3, 0.2)
    plate.rotation.x = 0.35
    const tank = add(new THREE.CylinderGeometry(0.22, 0.22, o.lengthM, 28), std('#dfe3e5', 0.35, 0.5), 0, 0.62, -o.widthM / 2 + 0.25)
    tank.rotation.z = Math.PI / 2
  } else if (o.kind === 'dish') {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.6), std('#8c9195', 0.5, 0.6), 0, 0.3)
    const d = add(new THREE.SphereGeometry(0.55, 28, 10, 0, Math.PI * 2, 0, 0.7), std('#dcdfe0', 0.5), 0, 0.35, 0.15)
    ;(d.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide
    d.rotation.x = -2.2
    d.position.y = 0.95
  } else {
    const h = Math.max(o.heightM, o.kind === 'other' ? 0.5 : 0.1)
    add(new THREE.BoxGeometry(Math.max(o.lengthM, 0.2), h, Math.max(o.widthM, 0.2)), o.kind === 'existing_panel' ? new THREE.MeshPhysicalMaterial({ color: '#1a2f57', roughness: 0.2, clearcoat: 1 }) : std('#a9a59a'), 0, h / 2)
  }
  return g
}

/**
 * Stand an item on its roof, square to the building like the panels. On a
 * slope a tank or AC unit gets the level steel stand it has in real life;
 * flat things (heaters, panels) lie with the slope.
 */
function seat(m: THREE.Group, o: Obstacle, s: PlanSection, h: (p: Pt) => number) {
  const turn = (-s.aspectDeg * Math.PI) / 180
  const here = h([o.x, o.y])
  m.position.set(o.x, here, -o.y)
  m.rotation.y = turn
  if (!s.sloped) return
  if (o.kind !== 'water_tank' && o.kind !== 'ac_unit') {
    const e = 0.2
    const gx = (h([o.x + e, o.y]) - h([o.x - e, o.y])) / (2 * e)
    const gy = (h([o.x, o.y + e]) - h([o.x, o.y - e])) / (2 * e)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-gx, 1, gy).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn))
    return
  }
  const [a, b] = [o.lengthM / 2 + 0.06, (o.kind === 'water_tank' ? o.lengthM : o.widthM) / 2 + 0.06]
  const corners = ([[-a, -b], [a, -b], [a, b], [-a, b]] as Pt[]).map(([lx, lz]) => {
    const [wx, wz] = [lx * Math.cos(turn) + lz * Math.sin(turn), -lx * Math.sin(turn) + lz * Math.cos(turn)]
    return { lx, lz, y: h([o.x + wx, o.y - wz]) }
  })
  const deck = Math.max(...corners.map((c) => c.y), here) + 0.14
  const steel = new THREE.MeshStandardMaterial({ color: '#8e959a', roughness: 0.55, metalness: 0.5 })
  m.children.forEach((c) => (c.position.y += 0.04))
  const piece = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const q = new THREE.Mesh(geo, steel)
    q.position.set(x, y, z)
    q.castShadow = q.receiveShadow = true
    m.add(q)
  }
  piece(new THREE.BoxGeometry(a * 2, 0.08, b * 2), 0, 0, 0)
  for (const c of corners) {
    const len = deck - c.y + 0.04
    piece(new THREE.BoxGeometry(0.07, len, 0.07), c.lx * 0.94, -len / 2, c.lz * 0.94)
  }
  m.position.y = deck
}

/** Put a map point into the scene's metres (east, north of the first section's centre). */
function placer(plan: PlanSection[]): { to: (lng: number, lat: number) => Pt; from: (p: Pt) => [number, number] } | null {
  const o = plan.find((s) => s.origin)?.origin
  if (!o) return null
  const k = (6_371_008.8 * Math.PI) / 180
  const c = Math.cos((o.lat * Math.PI) / 180)
  return { to: (lng, lat) => [(lng - o.lng) * k * c, (lat - o.lat) * k], from: ([x, y]) => [o.lng + x / (k * c), o.lat + y / k] }
}

export default function RoofScene(props: SceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const p = useRef(props)
  p.current = props
  const api = useRef<{ build: () => void; panels: () => void; sun: () => void; frame: (v: 'angle' | 'top') => void; zoom: () => void } | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      p.current.onFail()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const dom = renderer.domElement
    dom.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y'
    dom.setAttribute('aria-hidden', 'true')
    el.appendChild(dom)
    const needle = document.createElement('div')
    needle.setAttribute('aria-hidden', 'true')
    needle.className = 'ke-rv-north'
    needle.innerHTML = '<svg viewBox="0 0 44 44" width="44" height="44"><circle cx="22" cy="22" r="21" fill="rgba(255,255,255,.92)"/><path d="M22 14l5 11-5-2.6-5 2.6z" fill="#d6402b"/><path d="M22 36l4-9-4 2-4-2z" fill="#9aa3a8"/><text x="22" y="12.5" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1f1f23">N</text></svg>'
    el.appendChild(needle)

    const scene = new THREE.Scene()
    // A plain sky for the glass to reflect: bright horizon, blue overhead, pale ground.
    const sky = new THREE.Scene()
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 24),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, map: canvasTexture(16, 256, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 256)
        g.addColorStop(0, '#86a6c6'); g.addColorStop(0.4, '#c3d6e4'); g.addColorStop(0.5, '#fbfaf4'); g.addColorStop(0.52, '#c4c1ae'); g.addColorStop(1, '#96967f')
        c.fillStyle = g; c.fillRect(0, 0, 16, 256)
      }) }),
    )
    sky.add(dome)
    const pm = new THREE.PMREMGenerator(renderer)
    const env = pm.fromScene(sky, 0.02)
    scene.environment = env.texture
    scene.environmentIntensity = 0.55
    const sun = new THREE.DirectionalLight('#fff3dc', 3)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0008
    sun.shadow.normalBias = 0.07
    sun.shadow.radius = 3
    scene.add(sun, sun.target)

    scene.background = new THREE.Color('#dfe8e6')
    scene.fog = new THREE.Fog('#dfe8e6', 60, 200)
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 900)
    const controls = new OrbitControls(camera, dom)
    controls.enableDamping = true
    controls.enablePan = false
    controls.enableZoom = false // the wheel and pinch stay with the page; buttons zoom instead
    controls.maxPolarAngle = Math.PI / 2 - 0.06
    dom.style.touchAction = 'pan-y'

    const world = new THREE.Group() // building, ground and items
    const array = new THREE.Group() // panels and racks
    scene.add(world, array)
    const panelTex = panelTexture()
    const glass = new THREE.MeshPhysicalMaterial({ map: panelTex, roughness: 0.16, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 })
    const alu = new THREE.MeshStandardMaterial({ color: '#b9bec2', roughness: 0.35, metalness: 0.85 })
    const roofTex: Partial<Record<RoofType, THREE.Texture>> = {}
    let items: { g: THREE.Object3D; pick: Picked }[] = []
    let ring: THREE.Mesh | null = null
    let centre = V(0, 0, 0)
    let radius = 10
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const clear = (g: THREE.Group) => {
      g.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) if (mat !== glass && mat !== alu) mat.dispose()
        ;(o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose()
      })
      g.clear()
    }

    let raf = 0
    let busy = 0
    let fly: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null
    const draw = () => {
      raf = 0
      if (fly) {
        const t = Math.min(1, (performance.now() - fly.t0) / 700)
        const e = 1 - (1 - t) ** 3
        camera.position.lerpVectors(fly.from, fly.to, e)
        if (t >= 1) fly = null
        busy = 2
      }
      if (controls.update()) busy = 2
      renderer.render(scene, camera)
      needle.style.transform = `rotate(${THREE.MathUtils.radToDeg(controls.getAzimuthalAngle())}deg)`
      if (busy-- > 0) ask()
    }
    const ask = () => { if (!raf) raf = requestAnimationFrame(draw) }
    controls.addEventListener('change', ask)
    controls.addEventListener('start', () => (fly = null))

    function build() {
      const { plan, selected, near, heights, trees } = p.current
      clear(world)
      items = []
      const off = offsets(plan)
      const all = plan.flatMap((s, i) => s.poly.map((q) => [q[0] + off[i][0], q[1] + off[i][1]] as Pt))
      const [x0, x1] = [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[0]))]
      const [y0, y1] = [Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[1]))]
      centre = V((x0 + x1) / 2, WALL, -(y0 + y1) / 2)
      radius = Math.max(6, Math.hypot(x1 - x0, y1 - y0) / 2)

      // The land: tilted as the terrain map says, but never up over the eaves.
      const lean = Math.hypot(...p.current.slope)
      const f = lean > 0 ? Math.min(1, (WALL - 0.8) / (lean * radius)) : 0
      const [gx, gy] = [p.current.slope[0] * f, p.current.slope[1] * f]
      const mid: Pt = [(x0 + x1) / 2, (y0 + y1) / 2]
      const land = (x: number, y: number) => gx * (x - mid[0]) + gy * (y - mid[1])
      const wall = new THREE.MeshStandardMaterial({ color: '#eee9df', roughness: 0.95, side: THREE.DoubleSide })
      plan.forEach((s, i) => {
        if (!s.first) return // another face of a section already drawn
        const spec = surfaces[s.roofType]
        const top = new THREE.MeshStandardMaterial({ map: (roofTex[s.roofType] ??= spec.tex()), roughness: spec.rough, metalness: spec.metal, side: THREE.DoubleSide })
        const trim = new THREE.MeshStandardMaterial({ color: s.roofType === 'flat' ? '#bdbab1' : s.roofType === 'zinc' ? '#9aa1a5' : '#57463d', roughness: 0.8, side: THREE.DoubleSide })
        const g = new THREE.Group()
        g.position.set(off[i][0], 0, -off[i][1])
        const h = heightAt(s)
        const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
          const m = new THREE.Mesh(geo, mat)
          m.castShadow = m.receiveShadow = true
          g.add(m)
        }
        const outline = withRidge(s)
        for (const q of s.slopes) if (q.poly.length > 2) mesh(surface(q.poly, h, q.aspectDeg, spec.metres), top)
        const edge = s.sloped ? 0.12 : 0.22
        mesh(skirt(outline, (q) => h(q) - edge, h), trim)
        mesh(skirt(inset(outline, 0.3), (q) => land(q[0] + off[i][0], q[1] + off[i][1]) - 0.3, (q) => h(q) - 0.04), wall)
        s.obstacles.forEach((o, index) => {
          const m = itemMesh(o)
          seat(m, o, s, h)
          g.add(m)
          items.push({ g: m, pick: { kind: 'item', section: s.part, index } })
          if (selected?.kind === 'item' && selected.section === s.part && selected.index === index) {
            ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(o.lengthM, o.widthM) / 2 + 0.3, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: '#3ddc84' }))
            ring.rotation.x = Math.PI / 2
            ring.position.y = 0.08
            m.add(ring)
          }
        })
        world.add(g)
      })

      const map = placer(plan)
      if (map) {
        for (const n of near) {
          const pts = n.ring.slice(0, -1).map(([lng, lat]) => map.to(lng, lat))
          const above = heights[n.id]
          const on = selected?.kind === 'near' && selected.id === n.id
          const g = new THREE.Group()
          const mat = new THREE.MeshStandardMaterial({ color: on ? '#9fd8b4' : above == null ? '#b9bbb6' : '#d9d5cb', roughness: 0.95, side: THREE.DoubleSide })
          // Pulled in a touch so a shared wall doesn't flicker against ours.
          const edge = inset(pts, 0.05)
          const lid = above == null ? (q: Pt) => land(q[0], q[1]) + 0.12 : () => WALL + above
          for (const geo of [surface(edge, lid, 0, 4), skirt(edge, (q) => land(q[0], q[1]) - 0.3, lid)]) {
            const m = new THREE.Mesh(geo, mat)
            m.receiveShadow = true
            m.castShadow = above != null
            g.add(m)
          }
          world.add(g)
          items.push({ g, pick: { kind: 'near', id: n.id } })
        }
        trees.forEach((t, index) => {
          const [x, y] = map.to(t.lng, t.lat)
          const foot = land(x, y)
          const top = WALL + t.aboveM
          const g = new THREE.Group()
          g.position.set(x, foot, -y)
          const tall = Math.max(2, top - foot)
          const on = selected?.kind === 'tree' && selected.index === index
          const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: on ? '#58b36b' : '#56763f', roughness: 1, flatShading: true }))
          crown.scale.set(TREE_R, tall * 0.36, TREE_R)
          crown.position.y = tall * 0.64
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, tall * 0.5, 10), new THREE.MeshStandardMaterial({ color: '#6d5745', roughness: 1 }))
          trunk.position.y = tall * 0.25
          for (const m of [crown, trunk]) (m.castShadow = m.receiveShadow = true), g.add(m)
          world.add(g)
          items.push({ g, pick: { kind: 'tree', index } })
        })
      }

      const far = radius * 14
      const ground = new THREE.Mesh(new THREE.CircleGeometry(far, 64), new THREE.MeshStandardMaterial({ roughness: 1, color: '#c9cfbd' }))
      ground.quaternion.setFromUnitVectors(V(0, 0, 1), V(-gx, 1, gy).normalize())
      ground.position.set(mid[0], 0, -mid[1])
      ground.receiveShadow = true
      world.add(ground)
      ;(scene.fog as THREE.Fog).near = radius * 7
      ;(scene.fog as THREE.Fog).far = far * 0.95
      panels()
      light()
    }

    function panels() {
      const { plan, chosen } = p.current
      clear(array)
      const off = offsets(plan)
      const hs = plan.map(heightAt)
      if (p.current.spots) {
        const on = new Set(chosen.map((c) => c.cell))
        const dots: THREE.Vector3[] = []
        plan.forEach((s, i) => s.cells.forEach((c) => {
          if (on.has(c)) return
          const q = c.corners.map((k) => V(k[0] + off[i][0], hs[i](k) + 0.16, -(k[1] + off[i][1])))
          q.forEach((a, n) => dots.push(a, q[(n + 1) % 4]))
        }))
        const free = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dots), new THREE.LineDashedMaterial({ color: '#1767c9', dashSize: 0.18, gapSize: 0.12 }))
        free.computeLineDistances()
        array.add(free)
      }
      if (!chosen.length) return ask()
      const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), alu, chosen.length)
      const face = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glass, chosen.length)
      const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), alu, chosen.length * 5)
      let leg = 0
      const M = new THREE.Matrix4()
      chosen.forEach(({ section, cell }, i) => {
        const s = plan[section]
        const h = hs[section]
        const rise = s.sloped ? 0 : Math.hypot(cell.corners[3][0] - cell.corners[0][0], cell.corners[3][1] - cell.corners[0][1]) * Math.tan((s.tiltDeg * Math.PI) / 180)
        const lift = s.sloped ? 0.11 : 0.16
        const at = (q: Pt, up: number) => V(q[0] + off[section][0], h(q) + lift + up, -(q[1] + off[section][1]))
        const [a, b, d] = [at(cell.corners[0], 0), at(cell.corners[1], 0), at(cell.corners[3], rise)]
        const x = b.clone().sub(a)
        const y = d.clone().sub(a)
        const mid = a.clone().addScaledVector(x, 0.5).addScaledVector(y, 0.5)
        const [w, l] = [x.length(), y.length()]
        const [ux, uy] = [x.clone().normalize(), y.clone().normalize()]
        const n = ux.clone().cross(uy)
        M.makeBasis(ux.clone().multiplyScalar(w), uy.clone().multiplyScalar(l), n.clone().multiplyScalar(0.035)).setPosition(mid)
        frame.setMatrixAt(i, M)
        // The picture on the glass has its short side across; turn it for a panel lying on its side.
        const rim = 0.022
        if (w <= l) M.makeBasis(ux.clone().multiplyScalar(w - rim), uy.clone().multiplyScalar(l - rim), n)
        else M.makeBasis(uy.clone().multiplyScalar(l - rim), ux.clone().multiplyScalar(-(w - rim)), n)
        M.setPosition(mid.clone().addScaledVector(n, 0.0195))
        face.setMatrixAt(i, M)
        if (!s.sloped) {
          const base = WALL + s.levelM
          for (const t of [0.12, 0.88])
            for (const z of [0.06, 0.94]) {
              const top = a.clone().addScaledVector(x, t).addScaledVector(y, z)
              const tall = Math.max(0.04, top.y - base - 0.02)
              M.makeScale(0.04, tall, 0.04).setPosition(V(top.x, base + tall / 2, top.z))
              legs.setMatrixAt(leg++, M)
            }
          // Ballast rail under the row.
          const r = a.clone().addScaledVector(y, 0.5)
          M.makeBasis(ux.clone().multiplyScalar(w), V(0, 0.05, 0), V(ux.z, 0, -ux.x).multiplyScalar(-0.05)).setPosition(V(r.x + x.x / 2, base + 0.03, r.z + x.z / 2))
          legs.setMatrixAt(leg++, M)
        }
      })
      legs.count = leg
      frame.castShadow = legs.castShadow = true
      frame.receiveShadow = face.receiveShadow = true
      array.add(frame, face, legs)
      ask()
    }

    function light() {
      const { latDeg, day, hour } = p.current
      const { vec, elevationDeg } = sunAt(latDeg, day, hour)
      const low = Math.max(0, Math.min(1, elevationDeg / 35))
      const dir = V(vec[0], Math.max(0.03, vec[2]), -vec[1]).normalize()
      const reach = radius * 1.7 + 14
      sun.position.copy(centre).addScaledVector(dir, reach * 2)
      sun.target.position.copy(centre)
      sun.color.set('#ffb267').lerp(new THREE.Color('#fff4e2'), low)
      sun.intensity = 0.5 + 3 * low
      const c = sun.shadow.camera
      c.left = c.bottom = -reach
      c.right = c.top = reach
      c.near = 1
      c.far = reach * 4
      c.updateProjectionMatrix()
      scene.environmentIntensity = 0.32 + 0.34 * low
      renderer.toneMappingExposure = 1.02
      ask()
    }

    function place(view: 'angle' | 'top') {
      const v = facingVector(p.current.plan[0]?.aspectDeg ?? 0)
      const aspect = camera.aspect || 1
      const wide = p.current.near.length || p.current.trees.length ? 1.12 : 0.86
      const d = (radius * wide) / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, aspect * 0.78)
      const side = 0.62
      const dir = view === 'top' ? V(0, 1, 0.001) : V(v[0] - v[1] * side, 0.78, -(v[1] + v[0] * side))
      controls.target.copy(centre)
      const to = centre.clone().addScaledVector(dir.normalize(), view === 'top' ? d * 1.02 : d)
      if (reduce || camera.position.lengthSq() < 0.01) camera.position.copy(to)
      else fly = { from: camera.position.clone(), to, t0: performance.now() }
      ask()
    }

    const size = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      ask()
    }
    const ro = new ResizeObserver(size)
    ro.observe(el)
    size()

    // Drag a tank or AC unit to where it really stands.
    const ray = new THREE.Raycaster()
    let tap: [number, number] | null = null
    let held: { pick: Picked; plane: THREE.Plane; dx: number; dz: number; moved: boolean } | null = null
    const aim = (e: PointerEvent) => {
      const r = dom.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
    }
    const hit = () => {
      const got = ray.intersectObjects(items.map((i) => i.g), true)[0]
      if (!got) return null
      return items.find((i) => { let o: THREE.Object3D | null = got.object; while (o) { if (o === i.g) return true; o = o.parent } return false }) ?? null
    }
    const down = (e: PointerEvent) => {
      aim(e)
      const it = hit()
      if (p.current.spots && it?.pick.kind !== 'item') {
        tap = [e.clientX, e.clientY]
        return
      }
      if (!it) return p.current.selected && p.current.onSelect(null)
      if (it.pick.kind !== 'near') {
        e.preventDefault()
        e.stopImmediatePropagation()
        dom.setPointerCapture(e.pointerId)
      }
      const w = it.g.getWorldPosition(V(0, 0, 0))
      if (it.pick.kind === 'near') return p.current.onSelect(it.pick)
      const plane = new THREE.Plane(V(0, 1, 0), -w.y)
      const at = ray.ray.intersectPlane(plane, V(0, 0, 0)) ?? w
      held = { pick: it.pick, plane, dx: w.x - at.x, dz: w.z - at.z, moved: false }
      p.current.onSelect(it.pick)
    }
    const move = (e: PointerEvent) => {
      aim(e)
      if (!held) {
        if (e.pointerType === 'mouse') { const it = hit(); dom.style.cursor = !it ? 'default' : it.pick.kind === 'near' ? 'pointer' : 'grab' }
        return
      }
      e.stopImmediatePropagation()
      const at = ray.ray.intersectPlane(held.plane, V(0, 0, 0))
      if (!at) return
      dom.style.cursor = 'grabbing'
      held.moved = true
      const [x, y] = [at.x + held.dx, -(at.z + held.dz)]
      if (held.pick.kind === 'tree') {
        const ll = placer(p.current.plan)?.from([x, y])
        if (ll) p.current.onMoveTree(held.pick.index, ...ll)
      } else if (held.pick.kind === 'item') {
        const { section, index } = held.pick
        const off = offsets(p.current.plan)[p.current.plan.findIndex((s) => s.part === section)]
        p.current.onMove(section, index, x - off[0], y - off[1])
      }
    }
    const spot = () => {
      const got = ray.intersectObjects([...array.children.filter((o) => o instanceof THREE.InstancedMesh), ...world.children], true)[0]
      if (!got) return
      const { plan } = p.current
      const off = offsets(plan)
      for (const [i, s] of plan.entries()) {
        const at: Pt = [got.point.x - off[i][0], -got.point.z - off[i][1]]
        const cell = s.cells.find((c) => inside(at, c.corners))
        if (cell) return p.current.onSpot(i, cell)
      }
    }
    const up = (e: PointerEvent) => {
      held = null
      dom.style.cursor = 'default'
      // A tap, not a turn of the picture.
      if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 8) (aim(e), spot())
      tap = null
    }
    const touch = (e: TouchEvent) => { if (held) e.preventDefault() }
    dom.addEventListener('pointerdown', down, { capture: true })
    dom.addEventListener('pointermove', move, { capture: true })
    dom.addEventListener('pointerup', up)
    dom.addEventListener('pointercancel', up)
    dom.addEventListener('touchmove', touch, { passive: false })

    api.current = { build, panels, sun: light, frame: place, zoom: () => { camera.zoom = p.current.zoom; camera.updateProjectionMatrix(); ask() } }
    build()
    place(p.current.view)
    setReady(true)
    return () => {
      ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
      api.current = null
      controls.dispose()
      clear(world)
      clear(array)
      glass.dispose()
      alu.dispose()
      panelTex.dispose()
      Object.values(roofTex).forEach((t) => t?.dispose())
      env.dispose()
      pm.dispose()
      renderer.dispose()
      dom.remove()
      needle.remove()
    }
  }, [])

  const outline = JSON.stringify(props.plan.map((s) => [s.poly, s.aspectDeg, s.tiltDeg, s.shape, s.roofType, s.levelM, s.obstacles]).concat([props.near.map((n) => n.id), props.heights, props.trees, props.slope] as never[]))
  useEffect(() => { if (ready) api.current?.build() }, [outline, props.selected, ready])
  useEffect(() => { if (ready) api.current?.panels() }, [props.chosen, props.spots, ready])
  useEffect(() => { if (ready) api.current?.sun() }, [props.day, props.hour, props.latDeg, ready])
  useEffect(() => { if (ready) api.current?.zoom() }, [props.zoom, ready])
  const shape = JSON.stringify(props.plan.map((s) => [s.poly, s.aspectDeg]))
  useEffect(() => { if (ready) api.current?.frame(props.view) }, [props.view, shape, ready])

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />
}

/** The outline moved in by `d` metres on every side (out when negative), corners kept square. */
function inset(poly: Pt[], d: number): Pt[] {
  const p = poly.filter((a, i) => { const b = poly[(i + 1) % poly.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-3 })
  const turn = Math.sign(p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1] }, 0)) || 1
  const normal = (a: Pt, b: Pt): Pt => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn] }
  return p.map((q, i) => {
    const n = normal(p[(i + p.length - 1) % p.length], q)
    const m = normal(q, p[(i + 1) % p.length])
    const k = d / Math.max(0.25, 1 + n[0] * m[0] + n[1] * m[1]) // meets where both edges are d away; very sharp corners are blunted
    return [q[0] + (n[0] + m[0]) * k, q[1] + (n[1] + m[1]) * k] as Pt
  })
}
