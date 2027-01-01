'use client'

import 'maplibre-gl/dist/maplibre-gl.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Camera, Check, Grid2x2Plus, LocateFixed, Map as MapIcon, Maximize2, Minimize2, Minus, MousePointerClick, Pencil, PenLine, Plus, Ruler, Satellite, Send, SkipForward, Sparkles, Sun, Trash2, TreePine, Undo2, X } from 'lucide-react'
import { createKingstonMap } from '@/app/energy-map/_components/maps/mapSetup'
import MapSearch from '@/app/energy-map/_components/maps/MapSearch'
import { availableProviders, createSatellite, type Provider, type SatelliteView } from './satellite'
import { zoomForKind, type SearchHit } from '@/lib/map/search'
import { PARISHES, parishAt, JAMAICA_BOUNDS } from '@/lib/map/parishes'
import { card, label, input, muted, h2, Btn, fmt } from '@/app/my-energy/_components/ui'
import {
  SOLAR_DEFAULTS,
  footprintAreaM2,
  sizeRoof,
  estimateProduction,
  estimateSavings,
  solarBattery,
  recommendSystem,
  type SolarSavings,
  aspectText,
  ROOF_TYPES,
  ROOF_LABEL,
  isSloped,
  type RoofType,
  type SpecificYield,
} from '@/lib/energy/engine/solar'
import { CALC_ENGINE_VERSION } from '@/lib/energy/engine/version'
import { installPriceRange, type InstallPriceOutput } from '@/lib/energy/engine/installPrice'
import { useMyVehicle } from '@/components/garage/useMyVehicle'
import { encodeSnapshot, saveEstimate, simplifyRing, type SolarSnapshot } from '@/lib/solar/report'
import { plugsIn, vehicleName } from '@/lib/vehicles/vehicle'
import { useActiveRecord } from '@/lib/refdata/useRefData'
import { CalcReliability, CalcWorkings } from '@/components/calc/CalcKit'
import { LoadNotice, StaleNote } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, failureText, serverMessage, type FailureKind } from '@/lib/net/loadState'
import { buildWorkings, workingsReliability } from '@/lib/energy/workings'
import { useProfileSnapshot } from '@/lib/energy/useEnergyProfile'
import { applianceTimeOfUse } from '@/lib/energy/applianceTimeOfUse'
import type { SourcedInput } from '@/lib/energy/reliability'
import { tariffFromPublic } from '@/lib/refdata/types'
import { drivingEnergy } from '@/lib/energy/engine/ev'
import { weeklyToYearly } from '@/lib/energy/engine/units'
import { roofUtilisation, combineYields, choosePanels, toLocalMetres, fromLocalMetres, likelyFacing, nearestAspect, buildingAspects, defaultSpot, toObstacle, ringOnMap, cellAt, cellKey, panelsByKey, startModules, sunnyPlaces, PANEL_SIZES, ROOF_LAYOUT, type Equipment, type EquipmentKind, type PlacedItem, type Pt } from '@/lib/energy/engine/roofLayout'
import { applyShade, buildingStretch, crown, neighboursOf, splitBuilding, sunKept, type Ground, type Neighbour } from '@/lib/energy/engine/surroundings'
import { roofSuitability, roofConfidence, type RoofAnswers } from '@/lib/energy/engine/roofSurvey'
import { MeasureRoof, RoofQuestions, SuitabilityList, ConfidenceBadge, UtilisationTable, FACINGS, newSection, type MeasuredSection } from './RoofDetails'
import { analytics } from '@/lib/analytics'
import Glide from '@/components/motion/Glide'
import { useBills, usualMonthlyKwh } from '@/lib/bills/useBills'
import SolarPlay from './SolarPlay'
import CompassDial from './CompassDial'
import RoofView from './RoofView'
import { TREE_M, type Tree } from './tree'
import { PartSettings, SharedBuilding, newPart, type Part } from './RoofPart'
import { readGround } from './ground'
import { panelArt, NO_ART } from './panelArt'
import { createRoofLayer, grabHandles, handlesOf, onPhoto, photoCorners, pxPerMetre, type Handle, type RoofDrawing, type RoofLayer, type RoofPhoto } from './roofLayer'
import { boxAround, closeRing, crossesItself, metresFrom, middle, openRing, partAt as partUnder, splitRing, squareUp, step, type LngLat } from '@/lib/energy/engine/roofShape'
import { loadRoofPhoto, readRoofs, type LoadedPhoto } from './photo'
import type { RoofReading } from '@/lib/solar/roofReading'

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Roof {
  /** Null for a roof entered as measurements. */
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: any } | null
  areaM2: number
  center: { lat: number; lng: number }
  parish: string | null
  source: 'map_footprint' | 'drawn' | 'measured'
  /** Chosen or drawn while looking at satellite imagery. */
  imagery: boolean
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MIN_PICK_ZOOM = 15.5

function centroid(ring: [number, number][]) {
  const pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined)
  return { lng: pts.reduce((a, p) => a + p[0], 0) / pts.length, lat: pts.reduce((a, p) => a + p[1], 0) / pts.length }
}
const outerRing = (g: Roof['geometry']): [number, number][] => (!g ? [] : g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0])
/** Every outer ring — one per drawn section. */
const outerRings = (g: Roof['geometry']): [number, number][][] => (!g ? [] : g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p: any) => p[0]))

const EVERY_MONTH: number[] = Array(12).fill(1)
const NO_RINGS: LngLat[][] = []

const CORNER_HINT = 'Each arrow moves this corner 25 cm. The bin removes it.'
type Mode = 'pick' | 'draw' | 'edit' | 'split' | 'panels' | 'tree' | 'photo'
/** Outlines being changed, as open corners. `fresh`: not a roof yet, only a starting shape until the visitor says it's right. */
interface Work { rings: LngLat[][]; at: number; corner: number | null; fresh: boolean; found?: RoofReading }

export default function SolarEstimator() {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const parishes = useRef<any>(null)
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [mode, setMode] = useState<Mode>('pick')
  const modeRef = useRef(mode)
  modeRef.current = mode
  const [draft, setDraft] = useState<[number, number][]>([])
  const [roof, setRoof] = useState<Roof | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  // Bigger map: a full-window overlay (works on phones too, unlike the Fullscreen API on iOS).
  const [full, setFull] = useState(false)
  // Satellite: Apple's or Google's imagery (roof-level detail), in that provider's own map. Roofs and
  // outlines are ours, drawn on top; imagery is never copied into the Kingston map.
  const [view, setView] = useState<'map' | 'satellite'>('map')
  const viewRef = useRef(view)
  viewRef.current = view
  const [gState, setGState] = useState<'off' | 'loading' | 'ready' | 'failed' | 'rejected'>('off')
  const gStateRef = useRef(gState)
  const [gReason, setGReason] = useState<string | null>(null)
  gStateRef.current = gState
  const gEl = useRef<HTMLDivElement>(null)
  const sat = useRef<SatelliteView | null>(null)
  // Apple's imagery first when it's set up (sharper and cleaner over Jamaica), Google otherwise.
  const providers = useMemo(availableProviders, [])
  const [provider, setProvider] = useState<Provider | null>(providers[0] ?? null)

  // Roof settings and assumptions.
  // One entry per section of the roof; the first is the main one.
  const [parts, setParts] = useState<Part[]>([newPart()])
  const [partAt, setPartAt] = useState(0)
  const setPart = (i: number, patch: Partial<Part>) => setParts((now) => now.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const roofType = parts[0].type
  const setRoofType = (type: RoofType) => setPart(0, { type })
  const { facing, pitch } = parts[0]
  const [roofCondition, setRoofCondition] = useState<'good' | 'worn' | 'unsure'>('unsure')
  const [usablePct, setUsablePct] = useState('')
  const [moduleW, setModuleW] = useState(String(SOLAR_DEFAULTS.moduleWatts))
  const [moduleM2, setModuleM2] = useState(String(SOLAR_DEFAULTS.moduleAreaM2))
  const [moduleLong, setModuleLong] = useState<number | undefined>(undefined)
  const setPanelSize = (watts: number) => {
    const q = PANEL_SIZES.find((x) => x.watts === watts)!
    setModuleW(String(watts))
    setModuleM2((q.longM * q.shortM).toFixed(2))
    setModuleLong(q.longM)
    // Another size is another layout: begin again from the best places.
    setPanelPick(null)
    setPicked(null)
  }
  const [lossPct, setLossPct] = useState(String(SOLAR_DEFAULTS.systemLossPct))

  // Solar resource.
  const [yieldState, setYieldState] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; data?: SpecificYield; by?: Map<string, SpecificYield>; attribution?: string; error?: string; kind?: FailureKind }>({ status: 'idle' })
  const [yieldAttempt, setYieldAttempt] = useState(0)

  // Savings.
  const [usage, setUsage] = useState('')
  const [usageNote, setUsageNote] = useState<string | null>(null)
  const typeUsage = (v: string) => (setUsage(v), setUsageNote(null))
  // The number of panels being tried; null follows the suggestion.
  const [panelPick, setPanelPick] = useState<number | null>(null)
  // Kept JPS bills fill in the usual use, unless something was typed.
  const { bills } = useBills()
  useEffect(() => {
    const u = usualMonthlyKwh(bills)
    if (!u || (usage && !usageNote)) return
    setUsage(String(u.kwh))
    setUsageNote(`Average of your ${u.bills === 1 ? 'saved bill' : `last ${u.bills} saved bills`}`)
  }, [bills]) // eslint-disable-line react-hooks/exhaustive-deps
  // My Garage: optionally add the car's home charging to the use solar is sized for.
  const { vehicle: ev } = useMyVehicle((v) => plugsIn(v.powertrain) && v.homeCharging !== 'none')
  const [addEv, setAddEv] = useState(false)
  // Same engine as the EV tools: metered kWh including home-charging losses.
  const evEnergy = ev?.kmPerWeek && ev.specs.kwhPer100km ? drivingEnergy({ kmPerYear: weeklyToYearly(ev.kmPerWeek), evKwhPer100km: ev.specs.kwhPer100km.value, homeShare: 1 }) : null
  const evMonthlyKwh = evEnergy?.ok ? Math.round(evEnergy.value.homeWall.perMonth) : null
  const [daytimePct, setDaytimePct] = useState('40')
  // When the saved appliances run (audit §8.3): offered beside the field, applied only on request.
  const { profile } = useProfileSnapshot()
  const tou = useMemo(() => applianceTimeOfUse(profile), [profile])
  const touDayPct = tou?.split.ok ? String(Math.round(tou.split.value.daytimeShare * 100)) : null
  const [dayFromList, setDayFromList] = useState(false)
  const tariffState = useActiveRecord('tariff', 'residential')
  const priceState = useActiveRecord('install_price')
  const tariffRecord = tariffState.record
  const priceRecord = priceState.record
  const [batteryKwh, setBatteryKwh] = useState('')

  // Audit §11: pin / my location, measured sections, what's on the roof, suitability questions.
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const pinMarker = useRef<any>(null)
  const mlRef = useRef<any>(null)
  const [locating, setLocating] = useState(false)
  const [measuring, setMeasuring] = useState(false)
  const [sections, setSections] = useState<MeasuredSection[]>([newSection()])
  const [measureParish, setMeasureParish] = useState('')
  const [measureError, setMeasureError] = useState<string | null>(null)
  const [work, setWork] = useState<Work | null>(null)
  const [cutLine, setCutLine] = useState<LngLat[]>([])
  const [photo, setPhoto] = useState<(RoofPhoto & LoadedPhoto) | null>(null)
  const [reading, setReading] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const lens = useRef<HTMLDivElement>(null)
  // Panels picked one by one, for one exact layout; when the layout changes they become a number again.
  const [picked, setPicked] = useState<{ layout: string; keys: string[] } | null>(null)
  // What to go back to when the visitor taps undo.
  const undo = useRef<{ roof: Roof; parts: Part[]; placed: PlacedItem[]; shared: typeof shared }[]>([])
  const [undos, setUndos] = useState(0)
  // A building shared by several homes: its whole outline, how many homes, and which is the visitor's.
  const [shared, setShared] = useState<{ whole: [number, number][]; homes: number; mine: number } | null>(null)
  // What stands round the roof. Outlines come from the map; heights only from the visitor.
  const [buildings, setBuildings] = useState<[number, number][][]>([])
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [trees, setTrees] = useState<Tree[]>([])
  const [ground, setGround] = useState<Ground | null>(null)
  const [placed, setPlaced] = useState<PlacedItem[]>([])
  const [nothingOnRoof, setNothingOnRoof] = useState(false)
  const [answers, setAnswers] = useState<RoofAnswers>({})
  const [setbackM, setSetbackM] = useState('')
  const equipment = useMemo<Equipment[]>(() => {
    const by = new Map<EquipmentKind, Equipment>()
    for (const p of placed) by.set(p.kind, { kind: p.kind, count: (by.get(p.kind)?.count ?? 0) + 1, ...(p.kind === 'other' ? { areaM2: p.areaM2 } : {}) })
    return [...by.values()]
  }, [placed])

  // ── Map ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (!el.current) return
        const { ml, map: m, parishes: geo } = await createKingstonMap(el.current, 'light', { center: [-76.79, 18.01], zoom: 12, bounds: undefined, maxZoom: 23 })
        if (cancelled) return m.remove()
        parishes.current = geo
        mlRef.current = ml
        m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right') // bottom-right sat under the attribution badge on phones (audit §23.5a, target size)
        m.on('load', () => {
          m.addSource('roof', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
          m.addLayer({ id: 'roof-fill', type: 'fill', source: 'roof', paint: { 'fill-color': '#d9d5c9', 'fill-opacity': 0.95 } })
          m.addLayer({ id: 'roof-line', type: 'line', source: 'roof', paint: { 'line-color': '#e0a100', 'line-width': 2.5 } })
          m.addSource('panels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
          const only = (k: string) => ['==', ['get', 'k'], k] as any
          m.addLayer({ id: 'panels-ridge', type: 'line', source: 'panels', filter: only('ridge'), paint: { 'line-color': '#8d877a', 'line-width': 2 } })
          m.addLayer({ id: 'panels-shadow', type: 'fill', source: 'panels', filter: only('shadow'), paint: { 'fill-color': '#1c1a14', 'fill-opacity': 0.28, 'fill-antialias': false } })
          m.addLayer({ id: 'panels-fill', type: 'fill', source: 'panels', filter: only('panel'), paint: { 'fill-color': '#14233f' } })
          m.addLayer({ id: 'panels-cells', type: 'line', source: 'panels', filter: only('cell'), minzoom: 18.5, paint: { 'line-color': '#5f7596', 'line-width': 0.6 } })
          m.addLayer({ id: 'panels-line', type: 'line', source: 'panels', filter: only('panel'), paint: { 'line-color': '#d5dade', 'line-width': 1 } })
          m.addLayer({ id: 'panels-items', type: 'fill', source: 'panels', filter: only('item'), paint: { 'fill-color': '#2b2e31', 'fill-outline-color': '#6c7277' } })
          m.addLayer({ id: 'panels-trees', type: 'fill', source: 'panels', filter: only('tree'), paint: { 'fill-color': '#4f8a4f', 'fill-opacity': 0.55, 'fill-outline-color': '#2f5d33' } })
          if (!cancelled) setMapState('ready')
        })
        m.on('mousemove', 'building', () => modeRef.current === 'pick' && (m.getCanvas().style.cursor = 'pointer'))
        m.on('mouseleave', 'building', () => (m.getCanvas().style.cursor = ''))
        // Corners and side lengths sit in a layer of our own over the map, the same one the satellite views use.
        const own = createRoofLayer()
        m.getCanvasContainer().appendChild(own.svg)
        mapLayer.current = own
        m.on('move', () => paint.current())
        m.on('click', (e: any) => {
          if (onTap.current([e.lngLat.lng, e.lngLat.lat])) return
          if (m.getZoom() < MIN_PICK_ZOOM) {
            setHint('Zoom in until you can see your roof, then tap it.')
            m.easeTo({ center: e.lngLat, zoom: 17, duration: 900 })
            return
          }
          pickFeature(m.queryRenderedFeatures(e.point, { layers: ['building'] })[0], { lng: e.lngLat.lng, lat: e.lngLat.lat })
        })
        map.current = m
      } catch {
        if (!cancelled) setMapState('failed')
      }
    })()
    return () => {
      cancelled = true
      map.current?.remove()
      map.current = null
    }
  }, [])

  // The roof as it stands, or the outlines waiting to become one.
  const rings = useMemo<LngLat[][]>(() => (work?.fresh ? work.rings : roof?.geometry ? outerRings(roof.geometry).map(openRing) : NO_RINGS), [work?.fresh, work?.rings, roof]) // eslint-disable-line react-hooks/exhaustive-deps
  // Changing a corner keeps the view where it is; a newly chosen roof brings the camera in.
  const keepView = useRef(false)
  useEffect(() => {
    const m = map.current
    if (mapState !== 'ready' || !m) return
    m.getSource('roof')?.setData({ type: 'FeatureCollection', features: rings.map((q) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [closeRing(q)] } })) })
    m.setPaintProperty('roof-fill', 'fill-opacity', photo ? 0 : 0.95)
  }, [rings, photo, mapState])
  useEffect(() => {
    const m = map.current
    if (mapState !== 'ready' || !m || !roof?.geometry) return
    if (keepView.current) return void (keepView.current = false)
    // Come in close enough to see the panels.
    const pts = outerRings(roof.geometry).flat()
    const box = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] as const
    if (viewRef.current === 'map') m.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: { top: 130, bottom: 150, left: 40, right: 40 }, maxZoom: 21, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900 })
    else if (sat.current && sat.current.zoom() < 20) sat.current.moveTo((box[1] + box[3]) / 2, (box[0] + box[2]) / 2, 20)
  }, [roof, mapState])

  // ── Changing the outline ───────────────────────────────────────────────
  const mapLayer = useRef<RoofLayer | null>(null)
  const paint = useRef<() => void>(() => {})
  const onTap = useRef<(p: LngLat) => boolean>(() => false)
  // The corner under a finger, before it's let go.
  const live = useRef<{ ring?: LngLat[]; corner?: number; photo?: RoofPhoto; scale: number } | null>(null)

  const enterFull = () => { if (window.innerWidth <= 600) setFull(true) }
  function saveUndo() {
    if (!roof) return
    undo.current = [...undo.current.slice(-19), { roof, parts, placed, shared }]
    setUndos(undo.current.length)
  }
  function goBack() {
    const was = undo.current.pop()
    setUndos(undo.current.length)
    if (!was?.roof.geometry) return
    known.current = outerRings(was.roof.geometry).map(centroid)
    keepView.current = true
    setParts(was.parts)
    setPlaced(was.placed)
    setShared(was.shared)
    setRoof(was.roof)
    const back = outerRings(was.roof.geometry).map(openRing)
    setWork((w) => (w ? { rings: back, at: Math.min(w.at, back.length - 1), corner: null, fresh: false } : w))
  }
  function clearRoof() {
    undo.current = []
    setUndos(0)
    setRoof(null)
    setWork(null)
    setDraft([])
    setCutLine([])
    setPicked(null)
    setPanelPick(null)
    setShared(null)
    setPin(null)
    setMode('pick')
    setYieldState({ status: 'idle' })
    setHint('Tap your roof.')
  }
  /**
   * Make these outlines the roof. `from` says which part each one was (-1 for
   * a new one), so its type, slope and level stay with it, and tanks stay
   * where they stand on the ground.
   */
  function commit(next: LngLat[][], from: number[], o: { at?: number; moved?: number; source?: Roof['source']; found?: RoofReading } = {}) {
    saveUndo()
    const old = roof?.geometry ? outerRings(roof.geometry).map(openRing) : []
    const base = o.found?.parts
    let kept: Part[] = next.map((q, i) => {
      const had = from[i] >= 0 ? parts[from[i]] : undefined
      const f = base?.[i]
      return had ?? { ...newPart(parts[0].type, parts[0].pitch), facing: likelyFacing(toLocalMetres(q).pts), ...(f ? { shape: f.shape, level: f.level, ...(f.type ? { type: f.type } : {}) } : {}) }
    })
    if (kept[0].level) kept = kept.map((q) => ({ ...q, level: q.level - kept[0].level }))
    const origins = next.map((q) => toLocalMetres(q).origin)
    const put = (p: PlacedItem, ll: LngLat, was: number): PlacedItem[] => {
      const on = partUnder(next, ll)
      const section = on >= 0 ? on : from.indexOf(was)
      if (section < 0) return []
      const [x, y] = metresFrom(origins[section], ll)
      return [{ ...p, section, x, y }]
    }
    setPlaced([
      ...placed.flatMap((p) => (p.section === o.moved || !old[p.section] ? [p] : put(p, fromLocalMetres([p.x, p.y], toLocalMetres(old[p.section]).origin), p.section))),
      ...(photo && o.found ? o.found.items.flatMap((i) => put({ kind: i.kind, section: 0, x: 0, y: 0, ...(i.kind === 'other' ? { areaM2: 1 } : {}) }, onPhoto(photo, ...i.at), -1)) : []),
    ])
    known.current = next.map((q) => centroid(q))
    keepView.current = true
    const closed = next.map(closeRing)
    const g: NonNullable<Roof['geometry']> = closed.length > 1 ? { type: 'MultiPolygon', coordinates: closed.map((q) => [q]) } : { type: 'Polygon', coordinates: [closed[0]] }
    const c = centroid(next.flat())
    setParts(kept)
    setPartAt(o.at ?? 0)
    setRoof({ geometry: g, areaM2: footprintAreaM2(g), center: c, parish: parishes.current ? parishAt(parishes.current, c.lng, c.lat) : null, source: o.source ?? 'drawn', imagery: viewRef.current === 'satellite' || !!roof?.imagery || !!photo })
    // Moving a corner of one home in a row doesn't undo the row; a roof drawn somewhere else does.
    setShared((q) => (q && next.length === 1 && Math.hypot((centroid(q.whole).lng - c.lng) * 105_800, (centroid(q.whole).lat - c.lat) * 111_200) < 60 ? q : null))
  }
  const same = (n: number) => Array.from({ length: n }, (_, i) => i)
  /** Put changed corners in place: straight away for a roof, or into the waiting outline. */
  function reshape(ring: LngLat[], corner: number | null, moved = false) {
    if (!work) return
    const next = work.rings.map((q, i) => (i === work.at ? ring : q))
    setWork({ ...work, rings: next, corner })
    if (!work.fresh) commit(next, same(next.length), { at: work.at, ...(moved ? { moved: work.at, source: roof?.source } : {}) })
  }
  function startEdit(at = partAt, g = roof?.geometry ?? null, note = 'Hold a corner to zoom in and move it. Drag the arrows button to move the whole outline.') {
    if (!g) return
    const all = outerRings(g).map(openRing)
    setWork({ rings: all, at: Math.min(at, all.length - 1), corner: null, fresh: false })
    setMode('edit')
    setHint(note)
    enterFull()
  }
  function startDraw() {
    setDraft([])
    setMode('draw')
    setHint(roof ? 'Tap each corner of the next roof. It stays separate from the others.' : 'Tap each corner of one roof. Add the others after.')
    enterFull()
  }
  function done() {
    if (work?.fresh) {
      commit(work.rings, work.rings.map(() => -1), { found: work.found })
      undo.current = []
      setUndos(0)
      setPicked(null)
      setPanelPick(null)
      setHint(work.rings.length > 1 || work.found ? 'Now check the roof type of each part below the map.' : null)
    } else setHint(null)
    setWork(null)
    setCutLine([])
    setMode('pick')
  }
  function removePart() {
    if (!work) return
    if (work.rings.length < 2) return clearRoof()
    const keep = same(work.rings.length).filter((i) => i !== work.at)
    const next = keep.map((i) => work.rings[i])
    setWork({ ...work, rings: next, at: 0, corner: null, found: work.found && { ...work.found, parts: keep.map((i) => work.found!.parts[i]) } })
    if (!work.fresh) commit(next, keep)
  }
  function straighten() {
    if (!work) return
    const q = squareUp(work.rings[work.at])
    if (!q) return setHint('This outline isn’t close to square corners, so we left it alone.')
    reshape(q, null)
  }
  function nudgeCorner(east: number, north: number) {
    if (!work || work.corner == null) return
    const q = work.rings[work.at].map((p, i) => (i === work.corner ? step(p, east, north) : p))
    if (!crossesItself(q)) reshape(q, work.corner)
  }
  function dropCorner() {
    if (!work || work.corner == null) return
    const q = work.rings[work.at].filter((_, i) => i !== work.corner)
    if (q.length < 3 || crossesItself(q)) return setHint('An outline needs at least three corners.')
    reshape(q, null)
  }
  function splitWith(a: LngLat, b: LngLat) {
    setCutLine([])
    if (!work) return
    const two = splitRing(work.rings[work.at], a, b)
    if (!two) return setHint('That line doesn’t cut the roof in two. Tap on each side of it.')
    const from = same(work.rings.length)
    const next = work.rings.flatMap((q, i) => (i === work.at ? two : [q]))
    const was = from.flatMap((i) => (i === work.at ? [i, i] : [i]))
    const f = work.found
    setWork({ ...work, rings: next, corner: null, found: f && { ...f, parts: was.map((i) => f.parts[i]) } })
    if (!work.fresh) commit(next, was, { at: work.at })
    setMode('edit')
    setHint('Two roofs now. Tap either one to change it, and set each one’s type below the map.')
  }

  // Taps on either map. True when the tap was used here.
  onTap.current = (p) => {
    if (mode === 'photo') return true
    if (mode === 'draw') {
      setDraft((d) => [...d, p])
      if (draft.length === 2) setHint('Keep going, then tap Finish. Hold a corner to zoom in and move it.')
      return true
    }
    if (mode === 'tree') return markTree(...p), true
    if (mode === 'split') {
      if (cutLine.length) splitWith(cutLine[0], p)
      else (setCutLine([p]), setHint('Now tap where the line ends, past the other edge.'))
      return true
    }
    if (mode === 'panels') return togglePanel(p), true
    if (mode === 'edit' && work) {
      const at = partUnder(work.rings, p)
      if (at >= 0) (setWork({ ...work, at, corner: null }), setPartAt(at))
      else setWork({ ...work, corner: null })
      return true
    }
    if (!roof?.geometry) return false
    if (utilisation?.ok && chosen.length && cellAt(utilisation.value.plan, p)) return startPanels(), true
    const at = partUnder(rings, p)
    if (at >= 0) return setPartAt(at), startEdit(at), true
    // Nobody's own work is thrown away by a stray tap.
    if (undo.current.length || roof.source === 'drawn') return setHint('To do a different roof, tap the bin first.'), true
    return false
  }

  // Holding a corner, a side or the middle.
  const grab = useRef<{ handles: (toPoint: (p: LngLat) => { x: number; y: number }) => Handle[]; drag: (h: Handle, to: LngLat, scale: number) => void; drop: (h: Handle, to: LngLat, moved: boolean) => void }>(null!)
  const target: RoofDrawing['edit'] = mode === 'draw' && draft.length ? { ring: draft, closed: false, corner: null, at: -1 } : work && (mode === 'edit' || mode === 'split') ? { ring: work.rings[work.at], closed: true, corner: work.corner, at: work.at } : null
  const shifted = (ring: LngLat[], h: Handle, to: LngLat): { ring: LngLat[]; corner: number | undefined } => {
    if (h.kind === 'move') return { ring: ring.map((q) => [q[0] + to[0] - h.at[0], q[1] + to[1] - h.at[1]]), corner: undefined }
    if (h.kind === 'side') return { ring: [...ring.slice(0, h.i + 1), to, ...ring.slice(h.i + 1)], corner: h.i + 1 }
    return { ring: ring.map((q, i) => (i === h.i ? to : q)), corner: h.i }
  }
  const turned = (q: RoofPhoto, h: Handle, to: LngLat): RoofPhoto => {
    if (h.kind === 'move') return { ...q, at: to }
    const o = { lng: q.at[0], lat: q.at[1] }
    const [a, b] = [metresFrom(o, h.at), metresFrom(o, to)]
    const grow = Math.hypot(...b) / Math.hypot(...a)
    return { ...q, widthM: Math.min(400, Math.max(5, q.widthM * grow)), turnDeg: q.turnDeg - ((Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])) * 180) / Math.PI }
  }
  grab.current = {
    handles: (toPoint) => (mode === 'split' ? [] : handlesOf({ edit: target, photo, photoEdit: mode === 'photo' }, target ? pxPerMetre(target.ring[0], toPoint) : 1)),
    drag(h, to, scale) {
      if (mode === 'photo' && photo) live.current = { photo: turned(photo, h, to), scale }
      else if (target) live.current = { ...shifted(target.ring, h, to), scale }
      paint.current()
    },
    drop(h, to, moved) {
      live.current = null
      if (mode === 'photo') return moved && photo ? setPhoto({ ...photo, ...turned(photo, h, to) }) : paint.current()
      if (!target) return paint.current()
      if (!moved) {
        if (h.kind === 'corner' && mode === 'draw') {
          if (h.i === 0 && draft.length > 2) return finishDraw()
        } else if (h.kind === 'corner' && work) return setWork({ ...work, corner: work.corner === h.i ? null : h.i }), setHint(work.corner === h.i ? null : CORNER_HINT)
        return paint.current()
      }
      const { ring, corner } = shifted(target.ring, h, to)
      if (mode === 'draw') return setDraft(ring)
      if (h.kind !== 'move' && crossesItself(ring)) return paint.current(), setHint('That corner would cross another side, so we put it back.')
      reshape(ring, corner ?? null, h.kind === 'move')
    },
  }
  useEffect(() => {
    if (!lens.current) return
    return grabHandles({
      lens: lens.current,
      view: () => {
        const m = map.current
        if (viewRef.current === 'satellite') return gStateRef.current === 'ready' ? sat.current : null
        return m && { toPoint: (p) => m.project(p), toLngLat: (q) => { const c = m.unproject([q.x, q.y]); return [c.lng, c.lat] } }
      },
      handles: (toPoint) => grab.current.handles(toPoint),
      onDrag: (...a) => grab.current.drag(...a),
      onDrop: (...a) => grab.current.drop(...a),
    })
  }, [])

    function markTree(lng: number, lat: number) {
    setTrees((t) => [...t, { lng, lat, aboveM: TREE_M }])
    setMode('pick')
    setHint(null)
  }
  function pickFeature(f: any, at?: { lng: number; lat: number }) {
    if (!f) {
      // Give them a box to fit to their roof. It isn't a roof, and nothing is worked out, until they say so.
      if (!at) return setHint('No outline here yet. Use “Draw” and tap the corners of your roof.')
      setPin(at)
      setWork({ rings: [boxAround([at.lng, at.lat])], at: 0, corner: null, fresh: true })
      setMode('edit')
      setHint('Our map has no outline here. Fit this box to your roof, then tap Done.')
      enterFull()
      return
    }
    const g = f.geometry as NonNullable<Roof['geometry']>
    const c = centroid(outerRing(g))
    undo.current = []
    setUndos(0)
    setPicked(null)
    setPanelPick(null)
    setHint(null)
    setShared(null)
    // Map outlines and satellite pictures rarely line up exactly, so on the picture it opens ready to slide into place.
    if (viewRef.current === 'satellite') startEdit(0, g, 'Off your roof? Drag the arrows button to slide it into place.')
    setRoof({ geometry: g, areaM2: footprintAreaM2(g), center: c, parish: parishes.current ? parishAt(parishes.current, c.lng, c.lat) : null, source: 'map_footprint', imagery: viewRef.current === 'satellite' })
  }

  // ── Pin and “use my location” ──────────────────────────────────────────
  useEffect(() => {
    const m = map.current
    if (mapState !== 'ready' || !m || !mlRef.current) return
    if (!pin) {
      pinMarker.current?.remove()
      pinMarker.current = null
      return
    }
    if (!pinMarker.current) pinMarker.current = new mlRef.current.Marker({ color: '#1767c9' }).setLngLat([pin.lng, pin.lat]).addTo(m)
    else pinMarker.current.setLngLat([pin.lng, pin.lat])
  }, [pin, mapState])

  function useMyLocation() {
    if (!('geolocation' in navigator)) return setHint('This browser can’t share its location — search your address instead.')
    setLocating(true)
    setHint('Asking your browser for your location…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        const at = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        if (at.lat < JAMAICA_BOUNDS.south || at.lat > JAMAICA_BOUNDS.north || at.lng < JAMAICA_BOUNDS.west || at.lng > JAMAICA_BOUNDS.east) {
          setHint('Your location looks to be outside Jamaica — search your address instead.')
          return
        }
        setPin(at)
        map.current?.flyTo({ center: [at.lng, at.lat], zoom: 18, duration: viewRef.current === 'map' ? 1600 : 0, essential: true })
        if (viewRef.current === 'satellite') sat.current?.moveTo(at.lat, at.lng, 19)
        setHint(`Pinned to within about ${Math.max(5, Math.round(pos.coords.accuracy))} m. Now tap your roof.`)
      },
      (err) => {
        setLocating(false)
        setHint(err.code === err.PERMISSION_DENIED ? 'Location permission was declined — search your address or move the map instead.' : 'Couldn’t get your location — search your address instead.')
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  // ── Edit, add a section, or measure ────────────────────────────────────
  function useMeasurements() {
    const rows = sections.map((x) => ({ l: Number(x.lengthM), w: Number(x.widthM) }))
    if (rows.some((r) => !(r.l > 0 && r.w > 0))) return setMeasureError('Enter a length and width for every section.')
    const place = pin ?? PARISHES.find((p) => p.id === measureParish)?.center ?? null
    if (!place) return setMeasureError('Drop a pin on the map or choose your parish, so we can use the right sun data.')
    setMeasureError(null)
    setRoof({
      geometry: null,
      areaM2: rows.reduce((a, r) => a + r.l * r.w, 0),
      center: place,
      parish: pin ? (parishes.current ? parishAt(parishes.current, pin.lng, pin.lat) : null) : measureParish,
      source: 'measured',
      imagery: false,
    })
    setMeasuring(false)
  }

  /** Cut a shared building into homes and take one of them. */
  function pickHome(homes: number, mine: number) {
    if (!roof?.geometry) return
    const whole = shared?.whole ?? outerRing(roof.geometry)
    const ring = homes > 1 ? splitBuilding(whole, homes)[mine] : whole
    const g: NonNullable<Roof['geometry']> = { type: 'Polygon', coordinates: [ring] }
    setShared(homes > 1 ? { whole, homes, mine } : null)
    setRoof({ ...roof, geometry: g, areaM2: footprintAreaM2(g), center: centroid(ring) })
  }

  // ── Bigger map ─────────────────────────────────────────────────────────
  useEffect(() => {
    const m = map.current
    requestAnimationFrame(() => m?.resize())
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [full])
  useEffect(() => {
    sat.current?.setGestures(full)
  }, [full, gState])

  // ── Satellite (Apple or Google) ────────────────────────────────────────
  // Tapping a roof on the imagery uses OUR building outline at that spot: the
  // (hidden) Kingston map is moved there and asked which building is under it.
  const pickAt = useCallback(async (lng: number, lat: number, satZoom: number) => {
    const m = map.current
    if (!m) return
    m.jumpTo({ center: [lng, lat], zoom: Math.max(16.5, satZoom - 1) })
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 4000)
      m.once('idle', () => (clearTimeout(t), resolve()))
    })
    pickFeature(m.queryRenderedFeatures(m.project([lng, lat]), { layers: ['building'] })[0], { lng, lat })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const onSatTap = useCallback(
    (lng: number, lat: number, zoom: number) => {
      if (onTap.current([lng, lat])) return
      if (zoom < 17) {
        setHint('Zoom in until you can see your roof, then tap it.')
        sat.current?.moveTo(lat, lng, 19)
        return
      }
      pickAt(lng, lat, zoom)
    },
    [pickAt],
  )

  async function showSatellite(p: Provider | null = provider) {
    setView('satellite')
    if (!p) {
      // Keys are baked in at build time; without one there's no imagery source to load.
      setGState('failed')
      setGReason('no satellite imagery is set up on this deployment. Add NEXT_PUBLIC_MAPKIT_TOKEN (Apple, preferred) or NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY (Google) in Vercel (Production and Preview), then redeploy.')
      return
    }
    const m = map.current
    const prev = sat.current && gStateRef.current === 'ready' ? { ...sat.current.center(), zoom: sat.current.zoom() } : null
    const c = prev ?? (m ? { ...m.getCenter(), zoom: m.getZoom() + 1 } : { lat: 18.01, lng: -76.79, zoom: 17 })
    if (sat.current?.provider === p && gStateRef.current === 'ready') {
      if (!prev) sat.current.moveTo(c.lat, c.lng, Math.round(c.zoom))
      return
    }
    sat.current?.destroy()
    sat.current = null
    setProvider(p)
    setGState('loading')
    setGReason(null)
    try {
      if (!gEl.current) return
      const v = await createSatellite(p, {
        el: gEl.current,
        lat: c.lat,
        lng: c.lng,
        zoom: Math.round(c.zoom),
        greedy: full,
        onTap: onSatTap,
        onRejected: (why) => {
          setGState('rejected')
          setGReason(why)
        },
      })
      sat.current = v
      setGState((st) => (st === 'rejected' ? st : 'ready'))
    } catch (e) {
      setGState('failed')
      const who = p === 'apple' ? 'Apple’s' : 'Google’s'
      setGReason(
        (e as Error).message === 'timeout'
          ? `${who} map didn’t respond. Check your connection and try again.`
          : `the ${p === 'apple' ? 'Apple MapKit' : 'Google Maps'} script was blocked — a browser extension, network filter or the site’s security policy may be stopping it.`,
      )
    }
  }
  function showMap() {
    setView('map')
    const m = map.current
    // A map the provider refused (bad key) has no camera to hand back.
    const v = gState === 'ready' ? sat.current : null
    if (v && m) {
      const c = v.center()
      m.jumpTo({ center: [c.lng, c.lat], zoom: v.zoom() - 1 })
    }
  }

  function finishDraw() {
    if (draft.length < 3) return setHint('Tap at least three corners of the roof.')
    if (crossesItself(draft)) return setHint('Two sides cross each other. Move a corner so they don’t.')
    // Drawn while zoomed out: that isn't a roof.
    if (footprintAreaM2({ type: 'Polygon', coordinates: [closeRing(draft)] }) > 20_000) return (setDraft([]), setHint('That’s bigger than a building. Zoom in to your roof and draw it again.'))
    const next = [...(roof?.geometry ? rings : []), draft]
    setDraft([])
    commit(next, next.map((_, i) => (i < next.length - 1 ? i : -1)), { at: next.length - 1 })
    setWork({ rings: next, at: next.length - 1, corner: null, fresh: false })
    setMode('edit')
    setHint('Another roof on your home? Tap “Add roof”. If that’s all of it, tap Done.')
  }

  // ── Their own photo from above ─────────────────────────────────────────
  async function addPhoto(file: File | undefined) {
    if (!file) return
    try {
      const q = await loadRoofPhoto(file)
      const m = map.current
      const c = viewRef.current === 'satellite' && sat.current ? sat.current.center() : m.getCenter()
      const here = q.facts.lat != null && q.facts.lng != null && q.facts.lat > JAMAICA_BOUNDS.south && q.facts.lat < JAMAICA_BOUNDS.north && q.facts.lng > JAMAICA_BOUNDS.west && q.facts.lng < JAMAICA_BOUNDS.east
      const at: LngLat = here ? [q.facts.lng!, q.facts.lat!] : roof?.geometry ? middle(rings.flat()) : [c.lng, c.lat]
      if (photo) URL.revokeObjectURL(photo.url)
      setPhoto({ ...q, at, widthM: q.widthM ?? 40, turnDeg: q.facts.turnDeg ?? 0 })
      setWork(null)
      setMode('photo')
      setHint(here && q.widthM ? 'Placed from your photo’s own details. Nudge it if it’s off.' : 'Drag it over your home. Pull a corner to size and turn it until it matches.')
      if (viewRef.current === 'satellite') sat.current?.moveTo(at[1], at[0], 20)
      else m.jumpTo({ center: at, zoom: 19.3 })
      enterFull()
    } catch {
      setHint('That photo couldn’t be opened. Try a JPEG or PNG.')
    }
  }
  async function findRoofs() {
    if (!photo) return
    setReading(true)
    setHint('Looking for each separate roof. This takes up to a minute.')
    try {
      const found = await readRoofs(photo)
      const all = found.parts.map((q) => q.corners.map(([u, v]) => onPhoto(photo, u, v)))
      setWork({ rings: all, at: 0, corner: null, fresh: true, found })
      setMode('edit')
      setHint(`${all.length === 1 ? 'Found one roof' : `Found ${all.length} separate roofs`}. Tap each one, fix its corners, then Done.${found.note ? ` ${found.note}` : ''}`)
    } catch (e) {
      setHint((e as Error).message)
    } finally {
      setReading(false)
    }
  }

  function pickSearch(hit: SearchHit) {
    map.current?.flyTo({ center: [hit.lng, hit.lat], zoom: Math.max(17, zoomForKind(hit.kind)), duration: viewRef.current === 'map' ? 1600 : 0, essential: true })
    if (viewRef.current === 'satellite') sat.current?.moveTo(hit.lat, hit.lng, Math.max(18, zoomForKind(hit.kind) + 1))
    setHint('Now tap your roof.')
  }

  // ── Solar resource (PVGIS) ─────────────────────────────────────────────
  const tilt = roofType === 'flat' ? SOLAR_DEFAULTS.flatTiltDeg : Math.min(60, Math.max(0, Number(pitch) || SOLAR_DEFAULTS.pitchedTiltDeg))
  // For the simple area method only: flat roofs racked south, pitched roofs where they face.
  const aspect = roofType === 'flat' ? 0 : facing
  const loss = Math.min(40, Math.max(0, Number(lossPct) || SOLAR_DEFAULTS.systemLossPct))
  // Measured sections can face different ways: one PVGIS query per direction, weighted by area.
  const measuredRows = useMemo(() => sections.map((x) => ({ l: Number(x.lengthM) || 0, w: Number(x.widthM) || 0, facing: x.facing, pitch: Math.min(60, Math.max(0, Number(x.pitch) || SOLAR_DEFAULTS.pitchedTiltDeg)) })), [sections])
  // Every section's outline in metres, for guessing the slope and placing things on it.
  const outlines = useMemo<Pt[][]>(
    () => (!roof ? [] : roof.source === 'measured' ? measuredRows.map((r) => [[0, 0], [r.l, 0], [r.l, r.w], [0, r.w]] as Pt[]) : outerRings(roof.geometry).map((ring) => toLocalMetres(ring).pts)),
    [roof, measuredRows],
  )
  const sectionAspect = (i: number) => (roof?.source === 'measured' ? (isSloped(roofType) ? measuredRows[i]?.facing ?? 0 : 0) : isSloped((parts[i] ?? parts[0]).type) ? nearestAspect(outlines[i], (parts[i] ?? parts[0]).facing) : buildingAspects(outlines[i])[0])
  // A new outline: guess which slope gets the sun from the building's shape. An edited or extended roof keeps what was said about it.
  const known = useRef<{ lng: number; lat: number }[]>([])
  useEffect(() => {
    if (!roof) return
    const centres = roof.geometry ? outerRings(roof.geometry).map(centroid) : []
    const same = (i: number) => !!known.current[i] && !!centres[i] && Math.hypot((centres[i].lng - known.current[i].lng) * 105_800, (centres[i].lat - known.current[i].lat) * 111_200) < 10
    known.current = centres
    setPlaced((now) => (roof.geometry ? now.filter((p) => same(p.section)) : []))
    setParts((now) => (centres.length ? centres.map((_, i) => (same(i) && now[i] ? now[i] : { ...newPart(now[0].type, now[0].pitch), facing: outlines[i]?.length >= 3 ? likelyFacing(outlines[i]) : 0 })) : now.slice(0, 1)))
    setPartAt((i) => Math.min(i, Math.max(0, centres.length - 1)))
    if (!same(0)) setTrees([]), setHeights({})
  }, [outlines]) // eslint-disable-line react-hooks/exhaustive-deps

  // The buildings and the lie of the land round the chosen roof.
  const here = roof?.geometry ? `${roof.center.lng.toFixed(5)},${roof.center.lat.toFixed(5)}` : ''
  useEffect(() => {
    const m = map.current
    setBuildings([])
    setGround(null)
    if (!here || !m || mapState !== 'ready') return
    let gone = false
    const [lng, lat] = here.split(',').map(Number)
    if (viewRef.current === 'satellite') m.jumpTo({ center: [lng, lat], zoom: 17 })
    const read = () => {
      if (gone) return
      const reach = 0.0012
      const rings: [number, number][][] = []
      for (const f of m.querySourceFeatures('buildings', { sourceLayer: 'buildings' }))
        for (const r of outerRings(f.geometry)) if (r?.[0] && Math.abs(r[0][0] - lng) < reach && Math.abs(r[0][1] - lat) < reach) rings.push(r)
      setBuildings(rings)
    }
    const t = setTimeout(read, 1600)
    m.once('idle', read)
    readGround(lat, lng).then((g) => !gone && setGround(g), () => {}) // no terrain: the picture stays level and says nothing about hills
    return () => { gone = true; clearTimeout(t) }
  }, [here, mapState])
  const near = useMemo<Neighbour[]>(() => {
    if (!roof?.geometry) return []
    const mine = outerRings(roof.geometry)
    const homes = shared ? splitBuilding(shared.whole, shared.homes).filter((_, i) => i !== shared.mine) : []
    return neighboursOf(mine, [...homes, ...buildings])
  }, [roof, shared, buildings])
  const around = useMemo(() => [...near.filter((n) => heights[n.id] > 0).map((n) => ({ ring: n.ring, aboveM: heights[n.id] })), ...trees.map((t) => ({ ring: crown(t, 2.5), aboveM: t.aboveM }))], [near, heights, trees])

  /** Match what the visitor says is up there; anything new starts at the back of the roof until they drag it. */
  const changeEquipment = (list: Equipment[]) =>
    setPlaced((now) => {
      const next: PlacedItem[] = []
      for (const e of list) {
        const have = now.filter((p) => p.kind === e.kind).slice(0, e.count).map((p) => ({ ...p, areaM2: e.areaM2 }))
        next.push(...have)
        for (let n = have.length; n < e.count && outlines.length; n++) {
          const blank: PlacedItem = { kind: e.kind, section: 0, x: 0, y: 0, areaM2: e.areaM2 }
          const [x, y] = defaultSpot(outlines[0], sectionAspect(0), [...now.filter((p) => !list.some((l) => l.kind === p.kind) || p.kind !== e.kind), ...next].filter((p) => p.section === 0).map(toObstacle), toObstacle(blank))
          next.push({ ...blank, x, y })
        }
      }
      return next
    })
  const placedIndex = (section: number, index: number) => placed.map((p, i) => ({ p, i })).filter((q) => q.p.section === section)[index]?.i ?? -1

  // ── The layout ─────────────────────────────────────────────────────────
  // Whole panels set out on the roof (audit §11.3). The “usable %” override keeps the simple area method.
  const utilisation = useMemo(
    () =>
      roof && !usablePct.trim()
        ? roofUtilisation({
            sections:
              roof.source === 'measured'
                ? measuredRows.map((r) => ({ lengthM: r.l, widthM: r.w, aspectDeg: r.facing, pitchDeg: r.pitch, shape: 'one' as const }))
                : outerRings(roof.geometry).map((ring, i) => {
                    const q = parts[i] ?? parts[0]
                    return { ring, roofType: q.type, shape: q.shape === 'unsure' ? ('two' as const) : q.shape, aspectDeg: isSloped(q.type) && outlines[i] ? nearestAspect(outlines[i], q.facing) : undefined, pitchDeg: Math.min(60, Math.max(0, Number(q.pitch) || SOLAR_DEFAULTS.pitchedTiltDeg)), allSlopes: q.all, levelM: q.level, noPanels: q.none }
                  }),
            roofType,
            latDeg: roof.center.lat,
            around,
            equipment: [],
            placed,
            setbackM: setbackM.trim() ? Number(setbackM) : undefined,
            moduleWatts: Number(moduleW),
            moduleAreaM2: Number(moduleM2),
            moduleLongM: moduleLong,
          })
        : null,
    [roof, usablePct, measuredRows, outlines, parts, roofType, around, placed, setbackM, moduleW, moduleM2, moduleLong],
  )
  // The sun figures use the direction the panels really look, to the nearest 5°.
  const faces = useMemo(() => {
    if (utilisation?.ok) return utilisation.value.plan.map((p) => ({ tilt: p.tiltDeg, aspect: Math.round(p.aspectDeg / 5) * 5 || 0, weight: Math.max(p.cells.length, 0.01) }))
    if (roof?.source !== 'measured' || roofType === 'flat') return [{ tilt, aspect, weight: 1 }]
    return measuredRows.map((r) => ({ tilt: r.pitch, aspect: r.facing, weight: r.l * r.w }))
  }, [utilisation, roof?.source, roofType, measuredRows, tilt, aspect])
  const facesKey = JSON.stringify(faces)
  const mixedFaces = new Set(faces.map((f) => `${f.tilt}/${f.aspect}`)).size > 1
  useEffect(() => {
    if (!roof) return
    const ctrl = new AbortController()
    setYieldState({ status: 'loading' })
    const list: { tilt: number; aspect: number; weight: number }[] = JSON.parse(facesKey)
    const one = (f: { tilt: number; aspect: number }) =>
      fetchJson<{ yield: SpecificYield; attribution: string }>(`/api/solar/yield?${new URLSearchParams({ lat: String(roof.center.lat), lng: String(roof.center.lng), tilt: String(f.tilt), aspect: String(f.aspect), loss: String(loss) })}`, { signal: ctrl.signal, timeoutMs: 25_000 })
    const keys = [...new Set(list.map((f) => `${f.tilt}/${f.aspect}`))]
    Promise.all(keys.map((k) => one({ tilt: Number(k.split('/')[0]), aspect: Number(k.split('/')[1]) })))
      .then((res) => {
        const by = new Map(keys.map((k, i) => [k, res[i]]))
        const data = combineYields(list.map((f) => ({ y: by.get(`${f.tilt}/${f.aspect}`)!.yield, weight: f.weight })))
        if (!data) throw new Error('Solar data unavailable.')
        setYieldState({ status: 'ok', data, by: new Map(keys.map((k, i) => [k, res[i].yield])), attribution: [...new Set(res.map((r) => r.attribution))].join('; ') })
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return
        const kind = classifyFailure(e, navigator.onLine !== false)
        setYieldState({ status: 'error', kind, error: failureText(kind, 'solar data for this spot', serverMessage(e)) })
      })
    return () => ctrl.abort()
  }, [roof, facesKey, loss, yieldAttempt])

  // PVGIS already has the hills in it; the stand-in source doesn't.
  const hillsInSunData = !!yieldState.data?.source?.startsWith('PVGIS')
  const hills = yieldState.data && !hillsInSunData ? ground?.horizon : undefined

  // ── Engine ─────────────────────────────────────────────────────────────
  const sizing = useMemo(
    () =>
      utilisation ??
      (roof
        ? sizeRoof({
            footprintM2: roof.areaM2,
            roofType,
            usableFraction: Number(usablePct) / 100,
            moduleWatts: Number(moduleW),
            moduleAreaM2: Number(moduleM2),
          })
        : null),
    [utilisation, roof, roofType, usablePct, moduleW, moduleM2],
  )
  const mainFace = faces.reduce((a, f) => (f.weight > a.weight ? f : a), faces[0])
  const keptAll = useMemo(() => (utilisation?.ok ? sunKept(utilisation.value.plan, choosePanels(utilisation.value.plan, Infinity), roof!.center.lat, hills) : EVERY_MONTH), [utilisation, hills]) // eslint-disable-line react-hooks/exhaustive-deps
  const usageKwh = Number(usage) + (addEv && evMonthlyKwh ? evMonthlyKwh : 0)
  // With the household's use, size to that (capped by the roof); without it, show what the roof can hold.
  const recommendation = useMemo(
    () => (sizing?.ok && yieldState.status === 'ok' && yieldState.data && usage.trim() && usageKwh > 0 ? recommendSystem(sizing.value, applyShade(yieldState.data, keptAll), usageKwh, Number(moduleW) || SOLAR_DEFAULTS.moduleWatts) : null),
    [sizing, yieldState, keptAll, usage, usageKwh, moduleW],
  )
  const suggested = recommendation?.ok ? recommendation.value.modules : null
  // The exact places on offer; the same string means a panel picked earlier is still the same panel.
  const layout = useMemo(() => (utilisation?.ok ? utilisation.value.plan.map((q) => q.cells.map((c) => c.corners[0].map((n) => n.toFixed(2)).join()).join(' ')).join('|') : ''), [utilisation])
  const own = useMemo(() => (utilisation?.ok && picked?.layout === layout ? panelsByKey(utilisation.value.plan, picked.keys) : null), [utilisation, picked, layout])
  // Without a bill to size to: about 5 kW, less on a small roof, and only the places that get good sun.
  const start = sizing?.ok ? Math.min(startModules(sizing.value.modules, Number(moduleW) || SOLAR_DEFAULTS.moduleWatts), (utilisation?.ok && sunnyPlaces(utilisation.value.plan)) || Infinity) : 0
  const system = useMemo(() => {
    if (!sizing?.ok) return null
    const modules = own ? own.length : Math.min(picked?.keys.length || (panelPick ?? suggested ?? start), sizing.value.modules)
    return { modules, kwp: (modules * (Number(moduleW) || SOLAR_DEFAULTS.moduleWatts)) / 1000 }
  }, [sizing, own, picked, panelPick, suggested, start, moduleW])
  // Lay the chosen number of panels out on the roof, the map and the satellite picture.
  const chosen = useMemo(() => own ?? (utilisation?.ok ? choosePanels(utilisation.value.plan, system?.modules ?? 0) : []), [own, utilisation, system?.modules])
  const setPanels = (n: number | null) => (setPicked(null), setPanelPick(n))
  function togglePanel(at: LngLat | { section: number; cell: (typeof chosen)[number]['cell'] }) {
    if (!utilisation?.ok) return
    const c = Array.isArray(at) ? cellAt(utilisation.value.plan, at) : at
    if (!c) return setHint('Tap a panel to take it off, or a dashed space to add one.')
    const key = cellKey(c.section, c.cell)
    const keys = chosen.map((q) => cellKey(q.section, q.cell))
    setPicked({ layout, keys: keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key] })
    setHint(null)
  }
  function startPanels() {
    setWork(null)
    setMode('panels')
    setHint('Tap a panel to take it off. Tap a dashed space to add one.')
    enterFull()
  }
  const spots = useMemo<LngLat[][]>(() => {
    if (mode !== 'panels' || !utilisation?.ok) return NO_RINGS
    const on = new Set(chosen.map((c) => cellKey(c.section, c.cell)))
    return utilisation.value.plan.flatMap((q, i) => (q.origin ? q.cells.filter((c) => !on.has(cellKey(i, c))).map((c) => ringOnMap(c.corners, q.origin!)) : []))
  }, [mode, utilisation, chosen])
  const kept = useMemo(() => (utilisation?.ok ? sunKept(utilisation.value.plan, chosen, roof!.center.lat, hills) : EVERY_MONTH), [utilisation, chosen, hills]) // eslint-disable-line react-hooks/exhaustive-deps
  // Output of the panels actually used: each face's sun by its share of them, less the shade.
  const openSun = useMemo(() => {
    if (yieldState.status !== 'ok' || !yieldState.data) return null
    if (!utilisation?.ok || !chosen.length || !yieldState.by) return yieldState.data
    const plan = utilisation.value.plan
    const rows = plan.map((p, i) => ({ y: yieldState.by!.get(`${p.tiltDeg}/${Math.round(p.aspectDeg / 5) * 5 || 0}`), weight: chosen.filter((c) => c.section === i).length }))
    // Right after a change the new direction's sun data is still on its way.
    return rows.some((r) => r.weight && !r.y) ? yieldState.data : combineYields(rows.flatMap((r) => (r.y ? [{ y: r.y, weight: r.weight }] : [])))
  }, [yieldState, utilisation, chosen])
  const sun = useMemo(() => (openSun ? applyShade(openSun, kept) : null), [openSun, kept])
  const shadeLost = openSun && sun ? 1 - sun.annual / openSun.annual : 0
  const everyNearKnown = near.length > 0 && near.every((n) => heights[n.id] != null)
  const attached = !!shared || near.some((n) => n.attached)
  const checks = useMemo(
    () => roofSuitability(answers, { roofType, zincCondition: roofType === 'zinc' ? roofCondition : undefined, pitchDeg: isSloped(roofType) ? mainFace.tilt : undefined, aspectDeg: isSloped(roofType) ? mainFace.aspect : undefined, equipmentChecked: nothingOnRoof || equipment.length > 0, shadeLost: everyNearKnown || shadeLost > 0.004 ? shadeLost : undefined, attached }),
    [answers, roofType, roofCondition, mainFace.tilt, mainFace.aspect, nothingOnRoof, equipment, everyNearKnown, trees.length, shadeLost, attached],
  )
  const confidence = roof ? roofConfidence({ outline: roof.source, imagery: roof.imagery, checks }) : null
  const art = useMemo(() => (utilisation?.ok && !work?.fresh ? panelArt(utilisation.value.plan, chosen, trees.map((t) => crown(t, 2.5))) : NO_ART), [utilisation, chosen, trees, work?.fresh])
  useEffect(() => {
    const m = map.current
    const poly = (k: string, list: LngLat[][]) => list.map((q) => ({ type: 'Feature', properties: { k }, geometry: { type: 'Polygon', coordinates: [q] } }))
    const line = (k: string, list: LngLat[][]) => list.map((q) => ({ type: 'Feature', properties: { k }, geometry: { type: 'LineString', coordinates: q } }))
    if (mapState === 'ready' && m) m.getSource('panels')?.setData({ type: 'FeatureCollection', features: [...line('ridge', art.ridges), ...poly('shadow', art.shadows), ...poly('panel', art.panels), ...line('cell', art.cells), ...poly('tree', art.trees), ...poly('item', art.items)] })
  }, [art, mapState])
  // Everything we draw over the maps, in one go; also called on its own while a corner is moving.
  paint.current = () => {
    const l = live.current
    const d: RoofDrawing = {
      roofs: rings,
      art,
      spots,
      edit: target && l?.ring ? { ...target, ring: l.ring, corner: l.corner ?? null } : target,
      cut: cutLine,
      photo: l?.photo ?? photo,
      photoEdit: mode === 'photo',
      tapping: mode !== 'pick',
      scale: l?.scale ?? 1,
    }
    const m = map.current
    if (viewRef.current === 'map') m && mapLayer.current?.paint(d, (p) => m.project(p), false)
    else if (gStateRef.current === 'ready') sat.current?.draw(d)
  }
  useEffect(() => paint.current())
  useEffect(() => {
    const z = map.current?.doubleClickZoom
    if (mode === 'pick') z?.enable()
    else z?.disable()
    // The credits fold into their (i) once someone starts working on the map.
    if (mode !== 'pick') el.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
  }, [mode, mapState])
  const production = useMemo(() => (system && sun ? estimateProduction(system.kwp, sun) : null), [system?.kwp, sun]) // eslint-disable-line react-hooks/exhaustive-deps
  const tariff = tariffRecord ? tariffFromPublic(tariffRecord) : null
  const savings = useMemo(
    () => (production?.ok && tariff && usage.trim() && usageKwh >= 0 ? estimateSavings(tariff, production.value, [usageKwh], Math.min(100, Math.max(0, Number(daytimePct))) / 100, new Date().toISOString().slice(0, 10)) : null),
    [production, tariff, usage, usageKwh, daytimePct],
  )

  const hasBatteryPrice = priceRecord?.data.batteryPerKwhLow != null
  const dayFrac = Math.min(100, Math.max(0, Number(daytimePct))) / 100
  // Solar + battery: suggested size (or the visitor's), and the savings when the battery moves midday surplus to the evening.
  const battery = useMemo(
    () => (production?.ok && usage.trim() && usageKwh > 0 ? solarBattery(production.value, usageKwh, dayFrac, Number(batteryKwh) > 0 ? Number(batteryKwh) : undefined) : null),
    [production, usage, usageKwh, dayFrac, batteryKwh],
  )
  const batterySavings = useMemo(
    () => (battery?.ok && production?.ok && tariff && battery.value.batteryKwh > 0 ? estimateSavings(tariff, production.value, [usageKwh], battery.value.coveredShare, new Date().toISOString().slice(0, 10)) : null),
    [battery, production, tariff, usageKwh],
  )
  const priceFor = (bat: number | undefined, sv: typeof savings) =>
    system && priceRecord
      ? installPriceRange({ kwp: system.kwp, rates: priceRecord.data, batteryKwh: bat, annualSaving: sv?.ok ? { low: sv.value.annualDaytime, high: sv.value.annualUpper } : undefined })
      : null
  const cost = useMemo(() => priceFor(undefined, savings), [system?.kwp, priceRecord, savings]) // eslint-disable-line react-hooks/exhaustive-deps
  const batteryCost = useMemo(
    () => (hasBatteryPrice && battery?.ok && battery.value.batteryKwh > 0 ? priceFor(battery.value.batteryKwh, batterySavings) : null),
    [hasBatteryPrice, battery, batterySavings, system?.kwp, priceRecord], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // "How this was worked out" (audit §24.2).
  const workings = (() => {
    if (!roof || !system) return null
    const inputs: SourcedInput[] = [
      {
        label: 'Roof outline',
        value: `about ${fmt(roof.areaM2, 0)} m² — ${roof.source === 'map_footprint' ? 'building outline from the map' : roof.source === 'measured' ? 'measured by you' : 'drawn by you'}`,
        source: roof.source === 'map_footprint' ? 'reference' : 'entered',
      },
      { label: 'Roof type', value: [...new Set(parts.map((q) => ROOF_LABEL[q.type]))].join(' and '), source: 'entered' },
      ...(shared ? [{ label: 'Shared building', value: `home ${shared.mine + 1} of ${shared.homes}, cut evenly`, source: 'entered' as const }] : []),
      ...(shadeLost > 0.004 ? [{ label: 'Shade', value: `about ${Math.max(1, Math.round(shadeLost * 100))}% off the year, from what you marked${hills ? ' and the hills' : ''}`, source: 'entered' as const }] : []),
      ...faces.map((f, k) => ({
        label: faces.length > 1 ? `Roof face ${k + 1}` : 'Panel angle',
        value: `${f.tilt}° facing ${aspectText(f.aspect)}${utilisation?.ok && !utilisation.value.plan[k]?.sloped ? ' (flat-roof racking)' : ''}`,
        source: roofType === 'flat' || (roof.source !== 'measured' && pitch === String(SOLAR_DEFAULTS.pitchedTiltDeg)) ? ('assumed' as const) : ('entered' as const),
      })),
      ...(usablePct.trim() ? [{ label: 'Usable share of the roof', value: `${usablePct}%`, source: 'entered' as const }] : []),
      { label: 'Panel size', value: `${moduleW} W, ${moduleM2} m²`, source: moduleW === String(SOLAR_DEFAULTS.moduleWatts) && moduleM2 === String(SOLAR_DEFAULTS.moduleAreaM2) ? 'assumed' : 'entered' },
      { label: 'System losses', value: `${loss}%`, source: lossPct === String(SOLAR_DEFAULTS.systemLossPct) ? 'assumed' : 'entered' },
      ...(usage.trim() ? [{ label: 'Your use', value: `${usage} kWh a month`, source: 'entered' as const }] : []),
      ...(addEv && evMonthlyKwh ? [{ label: 'Home EV charging', value: `${evMonthlyKwh} kWh a month (My Garage)`, source: 'entered' as const }] : []),
      ...(usage.trim() ? [{ label: 'Used in daytime', value: dayFromList ? `${daytimePct}% (from when your appliances run)` : `${daytimePct}%`, source: dayFromList || daytimePct !== '40' ? ('entered' as const) : ('assumed' as const) }] : []),
      ...(tariff && savings?.ok ? [{ label: 'JPS tariff', value: tariff.name, source: 'reference' as const }] : []),
      ...(cost?.ok && priceRecord ? [{ label: 'Installed price', value: `J$${fmt(priceRecord.data.perKwpLow, 0)}–${fmt(priceRecord.data.perKwpHigh, 0)} per kWp`, source: 'reference' as const }] : []),
      ...(battery?.ok && battery.value.batteryKwh > 0 ? [{ label: 'Battery', value: `${fmt(battery.value.batteryKwh, 1)} kWh`, source: Number(batteryKwh) > 0 ? ('entered' as const) : ('assumed' as const) }] : []),
    ]
    return buildWorkings({
      method: [
        utilisation?.ok
          ? 'Panels = whole panels set out on the side of the roof that gets the sun, clear of the edges and of anything you placed up there, with paths between blocks.'
          : 'Panels = roof area × usable share ÷ panel area, rounded down.',
        own || panelPick != null ? 'You chose the panels.' : recommendation?.ok ? 'With your use entered, the system is sized so a year’s output roughly matches a year’s use — never more than fits on the roof.' : 'Without your use, this is a starting size of about 5 kW, not a recommendation.',
        'System size (kWp) = panels × panel watts ÷ 1000.',
        `Output = system size × what 1 kWp makes a year at this spot and angle, after ${loss}% losses${faces.length > 1 ? ', weighted by the panels on each face' : ''}. ${yieldState.data?.annualSd != null ? 'The range is the year-to-year weather spread.' : 'The range is ±10%, because this source gives no year-to-year spread.'}`,
        savings?.ok ? 'Savings = the JPS bill without solar minus the bill with it, at the tariff’s top (marginal) rate. The low figure counts only what you use while the sun is up; the high one counts every solar kWh. Export credits are not counted.' : '',
        cost?.ok ? 'Price = system size × our approved installed price per kWp (low–high). Payback = price ÷ yearly saving, before loan interest.' : '',
      ],
      inputs,
      sources: [
        yieldState.attribution ? { name: `Solar data for ${roof.parish ?? 'this location'}`, publisher: yieldState.attribution } : null,
        roof.source === 'map_footprint' ? { name: 'Roof outline', publisher: '© OpenStreetMap contributors / Overture Maps Foundation' } : null,
        tariff && savings?.ok && tariffRecord ? { name: tariffRecord.name, publisher: tariffRecord.source.title, date: tariffRecord.effectiveFrom, dateLabel: 'in force from' as const, url: tariffRecord.source.url ?? undefined } : null,
        cost?.ok && priceRecord ? { name: priceRecord.name, publisher: priceRecord.data.basis, date: priceRecord.source.retrievedAt, dateLabel: 'approved' as const } : null,
      ],
      assumptions: [
        ...(sizing?.ok ? sizing.assumptions : []),
        ...(production?.ok ? production.assumptions : []),
        ...(savings?.ok ? savings.assumptions : []),
        ...(cost?.ok ? cost.assumptions : []),
      ].map((a) => a.description),
    })
  })()

  // A portable snapshot of this estimate, for the printable report and “save to My Energy”.
  const snapshot = (): SolarSnapshot | null =>
    roof && system
      ? {
          v: 1,
          date: new Date().toISOString().slice(0, 10),
          engine: CALC_ENGINE_VERSION,
          place: { parish: roof.parish ? (PARISHES.find((p) => p.id === roof.parish)?.name ?? null) : null, lat: Math.round(roof.center.lat * 1e5) / 1e5, lng: Math.round(roof.center.lng * 1e5) / 1e5 },
          roof: { type: ROOF_LABEL[roofType], areaM2: Math.round(roof.areaM2), source: roof.source, ring: simplifyRing(outerRing(roof.geometry)) },
          system: { modules: system.modules, kwp: system.kwp, tiltDeg: faces[0].tilt, facing: mixedFaces ? 'several directions' : aspectText(faces[0].aspect), lossPct: loss },
          production: production?.ok ? { low: production.value.annualKwh.low, base: production.value.annualKwh.base, high: production.value.annualKwh.high, monthly: production.value.monthlyKwh.map((m) => Math.round(m)), source: yieldState.attribution ?? 'not recorded' } : null,
          usage: usage.trim() ? { monthlyKwh: usageKwh, daytimePct: Math.round(dayFrac * 100), evKwh: addEv ? evMonthlyKwh : null } : null,
          savings: savings?.ok && tariffRecord ? { daytime: savings.value.annualDaytime, upper: savings.value.annualUpper, tariff: tariffRecord.name } : null,
          battery: battery?.ok && battery.value.batteryKwh > 0 ? { kwh: battery.value.batteryKwh, daytime: batterySavings?.ok ? batterySavings.value.annualDaytime : null, upper: batterySavings?.ok ? batterySavings.value.annualUpper : null } : null,
          price: cost?.ok && priceRecord ? { low: cost.value.total.low, high: cost.value.total.high, paybackLow: cost.value.paybackYears?.low ?? null, paybackHigh: cost.value.paybackYears?.high ?? null, source: `${priceRecord.data.basis}, checked ${priceRecord.source.retrievedAt}` } : null,
          batteryPrice: batteryCost?.ok ? { low: batteryCost.value.total.low, high: batteryCost.value.total.high, paybackLow: batteryCost.value.paybackYears?.low ?? null, paybackHigh: batteryCost.value.paybackYears?.high ?? null } : null,
          assumptions: [...(production?.ok ? production.assumptions : []), ...(savings?.ok ? savings.assumptions : [])].map((a) => a.description).slice(0, 10),
        }
      : null
  // For the quote request: the parts of the roof and what the visitor marked, so our team starts from the real home.
  const siteNotes = [
    ...(shared ? [`Shared building: home ${shared.mine + 1} of ${shared.homes}`] : attached ? ['Joined to a neighbour'] : []),
    ...parts.map((q, i) => `${i ? `Part ${i + 1}` : 'Main part'}: ${ROOF_LABEL[q.type]}${isSloped(q.type) ? `, ${q.shape === 'unsure' ? 'shape unknown' : `${q.shape} slope${q.shape === 'one' ? '' : 's'}`}` : ''}${q.level ? `, ${q.level > 0 ? 'floor higher' : 'floor lower'}` : ''}`),
    ...(near.some((n) => heights[n.id] > 0) ? [`Higher buildings: ${[...new Set(near.filter((n) => heights[n.id] > 0).map((n) => n.side))].join(', ')}`] : []),
    ...(trees.length ? [`Trees marked: ${trees.length}`] : []),
    ...(ground?.downhill ? [`Land drops to the ${ground.downhill}`] : []),
  ].map((t) => t.slice(0, 80)).slice(0, 20)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  /** Bring the map into view first, for buttons further down the page. */
  const toMap = (then: () => void) => {
    lens.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    then()
  }

  const defaultUsable = Math.round((roofType === 'flat' ? SOLAR_DEFAULTS.usableFractionFlat : SOLAR_DEFAULTS.usableFractionPitched) * 100)
  const maxMonth = production?.ok ? Math.max(...production.value.monthlyKwh, usage.trim() ? usageKwh : 0) : 0

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{CSS}</style>
      <section className={`ke-solar-map${full ? ' is-full' : ''}`} data-view={view} data-mode={mode} aria-label="Choose your roof">
        <div ref={lens} className="ke-solar-lens" data-map-credits>
        <div ref={el} style={{ position: 'absolute', inset: 0, visibility: view === 'map' ? 'visible' : 'hidden' }} role="region" aria-label="Map — tap your roof" aria-hidden={view !== 'map'} />
        <div ref={gEl} style={{ position: 'absolute', inset: 0, visibility: view === 'satellite' ? 'visible' : 'hidden' }} role="region" aria-label="Satellite imagery — tap your roof" aria-hidden={view !== 'satellite'} />
        </div>
        {view === 'satellite' && gState !== 'ready' && (
          <div className="ke-solar-gmsg" role="status">
            {gState === 'loading' ? (
              'Loading satellite imagery…'
            ) : (
              <div>
                {gState === 'rejected' ? `${provider === 'apple' ? 'Apple' : 'Google'} refused the map key, so this satellite imagery isn’t available right now.` : 'Satellite imagery couldn’t load.'}
                {gReason && <small style={{ display: 'block', marginTop: 6, opacity: 0.85 }}>Why: {gReason}</small>}
                {providers.filter((p) => p !== provider).map((p) => (
                  <button key={p} type="button" className="ke-solar-alt" onClick={() => showSatellite(p)}>
                    Use {p === 'apple' ? 'Apple' : 'Google'} imagery instead
                  </button>
                ))}
                <small style={{ display: 'block', marginTop: 6, opacity: 0.85 }}>The map view still works — tap Map above.</small>
              </div>
            )}
          </div>
        )}
        {view === 'satellite' && providers.length > 1 && (
          <div className="ke-solar-src" role="group" aria-label="Imagery source">
            <Glide bg="#1f1f23" radius={8} />
            {providers.map((p) => (
              <button key={p} type="button" aria-pressed={provider === p} onClick={() => showSatellite(p)}>
                {p === 'apple' ? 'Apple' : 'Google'}
              </button>
            ))}
          </div>
        )}
        {mapState === 'ready' && (
          <>
            <div className="ke-solar-views">
              <div className="ke-solar-seg" role="group" aria-label="Map style">
                <Glide bg="#1f1f23" radius={10} />
                <button type="button" aria-pressed={view === 'map'} onClick={showMap}>
                  <MapIcon size={15} aria-hidden /> Map
                </button>
                <button type="button" aria-pressed={view === 'satellite'} onClick={() => showSatellite()}>
                  <Satellite size={15} aria-hidden /> Satellite
                </button>
              </div>
              <button type="button" className="ke-solar-full" onClick={() => setFull(!full)} aria-label={full ? 'Exit full screen' : 'Full screen map'} aria-pressed={full}>
                {full ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}
              </button>
            </div>
            <div data-theme="light">
              <MapSearch chargers={[]} onPick={pickSearch} />
            </div>
            <div className="ke-solar-dock">
            {!hint && mode === 'pick' && roof && system && system.modules > 0 && (
              <button type="button" className="ke-solar-hint is-go" onClick={() => (setFull(false), requestAnimationFrame(() => document.getElementById('solar-play')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })))}>
                {system.modules} panels{production?.ok ? `, ${fmt(production.value.annualKwh.base / 12, 0)} kWh a month` : ''} <ArrowDown size={15} aria-hidden />
              </button>
            )}
            {hint && (
              <p className="ke-solar-hint" role="status">
                {hint}
              </p>
            )}
            <div className="ke-solar-tools" data-testid="roof-tools">
              {mode === 'pick' && !roof && (
                <>
                  <button type="button" aria-pressed onClick={() => setHint('Tap your roof.')}><MousePointerClick size={15} aria-hidden /> Tap my roof</button>
                  <button type="button" onClick={startDraw}><PenLine size={15} aria-hidden /> Draw</button>
                  <button type="button" onClick={() => photoInput.current?.click()} data-testid="solar-photo"><Camera size={15} aria-hidden /> Photo</button>
                  <button type="button" onClick={() => (setRoof(null), setMeasuring(true), setFull(false), setHint(null))} data-testid="solar-measure"><Ruler size={15} aria-hidden /> Measure</button>
                  <button type="button" onClick={useMyLocation} disabled={locating} aria-label="Use my location" title="Use my location" data-testid="solar-locate"><LocateFixed size={15} aria-hidden /></button>
                </>
              )}
              {mode === 'pick' && roof && (
                <>
                  {roof.geometry && <button type="button" onClick={() => startEdit()} data-testid="map-edit"><Pencil size={15} aria-hidden /> Outline</button>}
                  {roof.geometry && utilisation?.ok && <button type="button" onClick={startPanels} data-testid="map-panels"><Grid2x2Plus size={15} aria-hidden /> Panels</button>}
                  {roof.geometry && <button type="button" onClick={() => (setMode('tree'), setHint('Tap the middle of a tree that stands higher than your roof.'))}><TreePine size={15} aria-hidden /> Tree</button>}
                  {roof.geometry && <button type="button" onClick={() => (photo ? (setMode('photo'), setHint(null)) : photoInput.current?.click())}><Camera size={15} aria-hidden /> Photo</button>}
                  <button type="button" onClick={clearRoof} aria-label="Clear this roof and start again" title="Clear this roof" data-testid="map-clear"><Trash2 size={15} aria-hidden /></button>
                </>
              )}
              {mode === 'tree' && <button type="button" onClick={() => (setMode('pick'), setHint(null))}><X size={15} aria-hidden /> Cancel</button>}
              {mode === 'draw' && (
                <>
                  <button type="button" onClick={() => (setDraft([]), setMode('pick'), setHint(null))}><X size={15} aria-hidden /> Cancel</button>
                  <button type="button" onClick={() => setDraft((d) => d.slice(0, -1))} disabled={!draft.length}><Undo2 size={15} aria-hidden /> Undo corner</button>
                  <button type="button" onClick={finishDraw} disabled={draft.length < 3} className="is-primary"><Check size={15} aria-hidden /> Finish</button>
                </>
              )}
              {mode === 'edit' && work && work.corner == null && (
                <>
                  <button type="button" onClick={goBack} disabled={!undos || work.fresh} aria-label="Undo" title="Undo"><Undo2 size={15} aria-hidden /></button>
                  <button type="button" onClick={straighten}>Straighten</button>
                  <button type="button" onClick={() => (setMode('split'), setCutLine([]), setHint('Tap just outside the roof where the split starts.'))}>Split</button>
                  {!work.fresh && <button type="button" onClick={startDraw}>Add roof</button>}
                  <button type="button" onClick={removePart} aria-label={work.rings.length > 1 ? 'Remove this part of the roof' : 'Remove this outline'} title="Remove"><Trash2 size={15} aria-hidden /></button>
                  <button type="button" onClick={() => (setWork({ ...work, corner: 0 }), setHint(CORNER_HINT))} aria-label="Move corners one step at a time" title="Move corners with buttons"><SkipForward size={15} aria-hidden /></button>
                  <button type="button" onClick={done} className="is-primary" data-testid="edit-done">Done</button>
                </>
              )}
              {mode === 'edit' && work && work.corner != null && (
                <>
                  <button type="button" aria-label={`Corner ${work.corner + 1} of ${work.rings[work.at].length}. Go to the next`} title="Next corner" onClick={() => setWork({ ...work, corner: (work.corner! + 1) % work.rings[work.at].length })}><SkipForward size={15} aria-hidden /></button>
                  <button type="button" aria-label="Move corner west" onClick={() => nudgeCorner(-0.25, 0)}><ArrowLeft size={16} aria-hidden /></button>
                  <button type="button" aria-label="Move corner north" onClick={() => nudgeCorner(0, 0.25)}><ArrowUp size={16} aria-hidden /></button>
                  <button type="button" aria-label="Move corner south" onClick={() => nudgeCorner(0, -0.25)}><ArrowDown size={16} aria-hidden /></button>
                  <button type="button" aria-label="Move corner east" onClick={() => nudgeCorner(0.25, 0)}><ArrowRight size={16} aria-hidden /></button>
                  <button type="button" onClick={dropCorner} aria-label="Remove this corner" title="Remove this corner"><Trash2 size={15} aria-hidden /></button>
                  <button type="button" onClick={() => (setWork({ ...work, corner: null }), setHint(null))} className="is-primary">OK</button>
                </>
              )}
              {mode === 'split' && <button type="button" onClick={() => (setCutLine([]), setMode('edit'), setHint(null))}><X size={15} aria-hidden /> Cancel</button>}
              {mode === 'panels' && sizing?.ok && (
                <>
                  <button type="button" onClick={() => setPanels(Math.max(1, (system?.modules ?? 1) - 1))} disabled={(system?.modules ?? 0) <= 1} aria-label="One panel fewer"><Minus size={16} aria-hidden /></button>
                  <span role="status">{system?.modules ?? 0} of {sizing.value.modules}</span>
                  <button type="button" onClick={() => setPanels(Math.min(sizing.value.modules, (system?.modules ?? 0) + 1))} disabled={(system?.modules ?? 0) >= sizing.value.modules} aria-label="One panel more"><Plus size={16} aria-hidden /></button>
                  <button type="button" onClick={() => setPicked({ layout, keys: [] })} disabled={!chosen.length}>Clear all</button>
                  <button type="button" onClick={() => setPanels(sizing.value.modules)} disabled={(system?.modules ?? 0) >= sizing.value.modules}>Fill</button>
                  <button type="button" onClick={() => (setMode('pick'), setHint(null))} className="is-primary">Done</button>
                </>
              )}
              {mode === 'photo' && photo && (
                <>
                  <label>Width <input inputMode="numeric" aria-label="Width of ground in the photo, in metres" value={Math.round(photo.widthM)} onChange={(e) => { const v = Number(e.target.value.replace(/\D/g, '')); if (v > 0 && v <= 400) setPhoto({ ...photo, widthM: v }) }} /> m</label>
                  <button type="button" onClick={findRoofs} disabled={reading} data-testid="photo-read"><Sparkles size={15} aria-hidden /> {reading ? 'Looking…' : 'Find roofs'}</button>
                  <button type="button" onClick={() => (URL.revokeObjectURL(photo.url), setPhoto(null), setMode('pick'), setHint(null))} aria-label="Remove the photo" title="Remove the photo"><Trash2 size={15} aria-hidden /></button>
                  <button type="button" onClick={() => (roof ? (setMode('pick'), setHint(null)) : startDraw())} className="is-primary">{roof ? 'Done' : 'Draw on it'}</button>
                </>
              )}
            </div>
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => (addPhoto(e.target.files?.[0]), (e.target.value = ''))} aria-label="Photo of your roof from above" />
            </div>
          </>
        )}
        {mapState === 'loading' && <div className="ke-solar-skeleton" role="status" aria-label="Loading map" />}
        {mapState === 'failed' && <p className="ke-solar-hint" role="alert">The map couldn’t start in this browser.</p>}
      </section>

      {view === 'satellite' && roof?.source === 'map_footprint' && <p style={{ ...muted, margin: '-12px 4px 0', fontSize: 12 }}>Outline: © OpenStreetMap contributors, Overture Maps Foundation</p>}
      {photo && mode === 'photo' && <p style={{ ...muted, margin: '-8px 4px 0', fontSize: 13 }}>Your photo stays on this device. If you tap “Find roofs”, a copy goes to our AI provider, Anthropic, to be read. We don’t keep it.</p>}
      {!roof && measuring && (
        <MeasureRoof
          sections={sections}
          onChange={setSections}
          sloped={isSloped(roofType)}
          pinLabel={pin ? `${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}${parishes.current && parishAt(parishes.current, pin.lng, pin.lat) ? `, ${PARISHES.find((p) => p.id === parishAt(parishes.current, pin.lng, pin.lat))?.name}` : ''}` : null}
          parish={measureParish}
          onParish={setMeasureParish}
          onUse={useMeasurements}
          onCancel={() => setMeasuring(false)}
          error={measureError}
        />
      )}
      {!roof && measuring && (
        <fieldset style={{ ...card, border: 0, display: 'grid', gap: 8 }}>
          <legend style={{ ...label, float: 'left', marginBottom: 6 }}>Roof type</legend>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ROOF_TYPES.map((t) => (
              <button key={t} type="button" className="ke-chip" aria-pressed={roofType === t} onClick={() => setRoofType(t)}>
                {ROOF_LABEL[t]}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {!roof && !measuring && (
        <section style={{ ...card }} aria-label="How it works">
          <ol className="ke-solar-how">
            <li><strong>Find your home</strong>Search your address, or let the locate button find you.</li>
            <li><strong>Tap your roof</strong>Outline missing? Draw it, or measure and type it in.</li>
            <li><strong>Try different sizes</strong>Slide the number of panels and watch your bill change.</li>
          </ol>
        </section>
      )}

      {roof && sizing?.ok && sizing.value.modules === 0 && !parts.every((q) => q.none) && (
        <p role="status" style={{ ...card, margin: 0, color: 'var(--ke-dark-text)' }}>That outline is too small for a full-size panel. Redraw it, or tap a bigger part of the roof.</p>
      )}
      {roof && system?.modules === 0 && sizing?.ok && sizing.value.modules > 0 && (
        <p role="status" style={{ ...card, margin: 0, color: 'var(--ke-dark-text)' }}>No panels on the roof yet. <button type="button" className="ke-chip" style={{ marginLeft: 8 }} onClick={() => setPanels(null)}>Put {suggested ?? start} back</button></p>
      )}
      {roof && system && system.modules > 0 && sizing?.ok && (
        <SolarPlay
          watts={Number(moduleW)}
          onWatts={setPanelSize}
          start={start}
          modules={system.modules}
          max={sizing.value.modules}
          suggested={suggested}
          kwp={system.kwp}
          monthlyKwh={production?.ok ? production.value.annualKwh.base / 12 : null}
          usage={usage}
          usageKwh={usageKwh}
          usageNote={usageNote}
          onUsage={typeUsage}
          onModules={setPanels}
          saving={savings?.ok ? { low: savings.value.annualDaytime, high: savings.value.annualUpper } : null}
          price={cost?.ok ? cost.value.total : null}
          loading={yieldState.status === 'loading'}
        />
      )}
      {roof && utilisation?.ok && system && system.modules > 0 && (
        <RoofView
          plan={utilisation.value.plan}
          chosen={chosen}
          latDeg={roof.center.lat}
          kept={kept}
          shadeLost={shadeLost}
          around={
            roof.geometry
              ? {
                  near,
                  heights,
                  onHeight: (id, aboveM) => setHeights((h) => ({ ...h, [id]: aboveM })),
                  onNoneHigher: () => (setTrees([]), setHeights(Object.fromEntries(near.map((n) => [n.id, 0])))),
                  trees,
                  onAddTree: () => {
                    // Starts just off the south side, where it matters most.
                    const s0 = Math.min(...outerRings(roof.geometry).flat().map((p) => p[1]))
                    setTrees((t) => [...t, { lng: roof.center.lng + (t.length * 6) / 105_800, lat: s0 - 4 / 111_200, aboveM: TREE_M }])
                  },
                  onTree: (index, t) => setTrees((now) => (t ? now.map((q, i) => (i === index ? { ...q, ...t } : q)) : now.filter((_, i) => i !== index))),
                  ground,
                  hillsInSunData,
                }
              : null
          }
          onPanel={(section, cell) => togglePanel({ section, cell })}
          onMove={(part, index, x, y) => {
            const at = placedIndex(part, index)
            setPlaced((now) => now.map((p, i) => (i === at ? { ...p, x, y } : p)))
          }}
          onAdd={(kind) => (setNothingOnRoof(false), changeEquipment(equipment.some((e) => e.kind === kind) ? equipment.map((e) => (e.kind === kind ? { ...e, count: e.count + 1 } : e)) : [...equipment, { kind, count: 1 }]))}
          onRemove={(part, index) => {
            const at = placedIndex(part, index)
            setPlaced((now) => now.filter((_, i) => i !== at))
          }}
        />
      )}
      {roof && (
        <div className="ke-solar-grid">
          <section style={{ ...card, display: 'grid', gap: 14, alignContent: 'start' }} aria-labelledby="roof-title">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
              <div>
                <h2 id="roof-title" style={h2}>Your roof</h2>
                <p style={{ ...muted, margin: '4px 0 0' }}>
                  ~{fmt(roof.areaM2, 0)} m² footprint · {roof.source === 'map_footprint' ? 'map building outline' : roof.source === 'measured' ? 'measured by you' : 'drawn by you'}
                  {roof.parish ? ` · ${PARISHES.find((p) => p.id === roof.parish)?.name}` : ''}
                </p>
              </div>
              <Btn variant="ghost" onClick={clearRoof} ariaLabel="Choose a different roof">
                <X size={15} aria-hidden />
              </Btn>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {roof.geometry ? (
                <>
                  <button type="button" className="ke-chip" onClick={() => toMap(() => startEdit())} data-testid="roof-edit">
                    <Pencil size={13} aria-hidden /> Edit outline
                  </button>
                  <button type="button" className="ke-chip" onClick={() => toMap(startDraw)} data-testid="roof-add-section">
                    <Plus size={13} aria-hidden /> Add another part
                  </button>
                </>
              ) : (
                <button type="button" className="ke-chip" onClick={() => (setRoof(null), setMeasuring(true))} data-testid="roof-edit-measure">
                  <Ruler size={13} aria-hidden /> Edit measurements
                </button>
              )}
            </div>
            {roof.geometry?.type === 'Polygon' && (
              <SharedBuilding homes={shared?.homes ?? 1} mine={shared?.mine ?? 0} long={roof.source === 'map_footprint' && buildingStretch(shared?.whole ?? outerRing(roof.geometry)) > 2.4} onChange={pickHome} />
            )}
            {roof.geometry && parts.length > 1 && (
              <div className="ke-solar-parts" role="group" aria-label="Part of the roof">
                {parts.map((_, i) => (
                  <button key={i} type="button" className="ke-chip" aria-pressed={partAt === i} onClick={() => setPartAt(i)}>{i ? `Part ${i + 1}` : 'Main part'}</button>
                ))}
              </div>
            )}
            {roof.geometry ? (
              <PartSettings key={partAt} part={parts[partAt] ?? parts[0]} outline={outlines[partAt]} main={partAt === 0} onChange={(q) => setPart(partAt, q)} />
            ) : (
              <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                <legend style={label}>Roof type</legend>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {ROOF_TYPES.map((t) => (
                    <button key={t} type="button" className="ke-chip" aria-pressed={roofType === t} onClick={() => setRoofType(t)}>
                      {ROOF_LABEL[t]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {roofType === 'zinc' && (
              <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                <legend style={label}>What state is the zinc in?</legend>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {([['good', 'Good — no rust or leaks'], ['worn', 'Rusty or leaking'], ['unsure', 'Not sure']] as const).map(([v, t]) => (
                    <button key={v} type="button" className="ke-chip" aria-pressed={roofCondition === v} onClick={() => setRoofCondition(v)}>
                      {t}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <RoofNote type={roofType} condition={roofCondition} />
            <RoofQuestions
              equipment={equipment}
              onEquipment={changeEquipment}
              nothingOnRoof={nothingOnRoof}
              onNothing={setNothingOnRoof}
              answers={answers}
              onAnswer={setAnswers}
            />
            <SuitabilityList checks={checks} />
            <details>
              <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>Assumptions you can change</summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginTop: 10 }}>
                <div>
                  <label htmlFor="s-usable" style={label}>Usable roof %</label>
                  <input id="s-usable" style={input} inputMode="numeric" placeholder={`auto (~${defaultUsable})`} value={usablePct} onChange={(e) => setUsablePct(e.target.value.replace(/[^\d.]/g, ''))} />
                </div>
                <div>
                  <label htmlFor="s-setback" style={label}>Edge clearance m</label>
                  <input id="s-setback" style={input} inputMode="decimal" placeholder={String(ROOF_LAYOUT.edgeSetbackM)} value={setbackM} onChange={(e) => setSetbackM(e.target.value.replace(/[^\d.]/g, ''))} />
                </div>
                <div>
                  <label htmlFor="s-mw" style={label}>Panel watts</label>
                  <input id="s-mw" style={input} inputMode="numeric" value={moduleW} onChange={(e) => setModuleW(e.target.value.replace(/[^\d.]/g, ''))} />
                </div>
                <div>
                  <label htmlFor="s-ma" style={label}>Panel area m²</label>
                  <input id="s-ma" style={input} inputMode="decimal" value={moduleM2} onChange={(e) => (setModuleLong(undefined), setModuleM2(e.target.value.replace(/[^\d.]/g, '')))} />
                </div>
                <div>
                  <label htmlFor="s-loss" style={label}>System losses %</label>
                  <input id="s-loss" style={input} inputMode="numeric" value={lossPct} onChange={(e) => setLossPct(e.target.value.replace(/[^\d.]/g, ''))} />
                </div>
              </div>
              <p style={{ ...muted, fontSize: 12.5, margin: '8px 0 0' }}>
                By default we lay whole panels out inside your outline after the edge clearance and take out what’s on the roof (see the breakdown). Typing a usable roof % instead switches to a simple share of the area ({SOLAR_DEFAULTS.usableFractionFlat * 100}% flat, {SOLAR_DEFAULTS.usableFractionPitched * 100}% zinc or sloped is typical). Flat roofs are assumed racked at {SOLAR_DEFAULTS.flatTiltDeg}°, square to the building on the side nearest south; on zinc and sloped roofs panels follow the roof.
              </p>
            </details>
          </section>

          <section style={{ ...card, display: 'grid', gap: 14, alignContent: 'start' }} aria-labelledby="result-title" aria-live="polite">
            <h2 id="result-title" style={h2}>Through the year</h2>
            {confidence && <ConfidenceBadge c={confidence} />}
            {sizing && !sizing.ok && <p role="alert" style={muted}>{sizing.message}</p>}
            {sizing?.ok && system && (
              <>
                <p style={{ ...muted, margin: 0, fontSize: 13 }}>
                  {panelPick != null
                    ? `You chose ${system.modules} panels. This roof fits up to ${sizing.value.modules}.`
                    : recommendation?.ok
                    ? recommendation.value.limitedByRoof
                      ? `Your use needs about ${recommendation.value.neededModules} panels, but this roof fits ${sizing.value.modules} — the estimate uses all of them.`
                      : `Sized to your use. This roof could hold up to ${sizing.value.modules} panels (${fmt(sizing.value.kwp, 1)} kWp).`
                    : `A starting size, not a recommendation. Enter your monthly kWh above to size a system to your use.`}
                </p>
                {utilisation?.ok && <UtilisationTable u={utilisation.value} assumptions={utilisation.assumptions} warnings={utilisation.warnings} moduleAreaM2={Number(moduleM2) || SOLAR_DEFAULTS.moduleAreaM2} />}
              </>
            )}
            {yieldState.status === 'loading' && <p role="status" style={muted}>Getting solar data for this spot…</p>}
            {yieldState.status === 'error' && <LoadNotice status={yieldState.kind === 'offline' ? 'offline' : 'failed'} failure={yieldState.kind} what="solar data for this spot" message={yieldState.kind === 'offline' ? null : yieldState.error} onRetry={() => setYieldAttempt((a) => a + 1)} testId="solar-yield-state" />}
            {production?.ok && (
              <>
                <p style={{ ...muted, margin: 0 }}>
                  About <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(production.value.annualKwh.low, 0)}–{fmt(production.value.annualKwh.high, 0)} kWh a year</strong> (typical {fmt(production.value.annualKwh.base, 0)}), roughly {fmt(production.value.annualKwh.base / 12, 0)} kWh a month, {mixedFaces ? `across ${faces.length} roof sections facing different ways` : `at ${faces[0].tilt}° facing ${aspectText(faces[0].aspect)}`}.
                </p>
                <figure style={{ margin: 0 }}>
                  <figcaption style={{ ...muted, fontSize: 12.5, marginBottom: 6 }}>Expected output by month (kWh){usage.trim() && usageKwh > 0 ? '. The dashed line is what you use' : ''}</figcaption>
                  <div className="ke-bars" role="img" aria-label={`Monthly output: ${production.value.monthlyKwh.map((v, i) => `${MONTHS[i]} ${Math.round(v)} kWh`).join(', ')}`}>
                    {usage.trim() && usageKwh > 0 && maxMonth > 0 && <span className="ke-use-line" aria-hidden style={{ bottom: `calc(18px + (100% - 36px) * ${usageKwh / maxMonth})` }} />}
                    {production.value.monthlyKwh.map((v, i) => (
                      <div key={i} className="ke-bar" title={`${MONTHS[i]}: ${fmt(v, 0)} kWh`}>
                        <i style={{ height: `${maxMonth ? (v / maxMonth) * 100 : 0}%` }} />
                        <span>{MONTHS[i][0]}</span>
                        <b>{fmt(v, 0)} kWh</b>
                      </div>
                    ))}
                  </div>
                </figure>
                <ul style={{ ...muted, fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
                  {[...(sizing?.ok && !utilisation ? sizing.assumptions : []), ...production.assumptions].map((a) => (
                    <li key={a.id}>{a.description}</li>
                  ))}
                  {production.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
                {yieldState.attribution && <p style={{ ...muted, fontSize: 12, margin: 0 }}>Solar data: {yieldState.attribution}.</p>}
              </>
            )}
          </section>

          <section style={{ ...card, display: 'grid', gap: 12, alignContent: 'start' }} aria-labelledby="save-title">
            <h2 id="save-title" style={h2}>What it could save</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label htmlFor="s-usage" style={label}>Your use (kWh / month)</label>
                <input id="s-usage" style={input} inputMode="numeric" placeholder="From your JPS bill" value={usage} onChange={(e) => typeUsage(e.target.value.replace(/[^\d.]/g, ''))} />
              </div>
              <div>
                <label htmlFor="s-day" style={label}>Used in daytime %</label>
                <input id="s-day" style={input} inputMode="numeric" value={daytimePct} onChange={(e) => (setDaytimePct(e.target.value.replace(/[^\d.]/g, '')), setDayFromList(false))} />
              </div>
            </div>
            {tou && (
              <p data-testid="solar-tou" style={{ ...muted, margin: 0, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {touDayPct != null ? (
                  dayFromList && daytimePct === touDayPct ? (
                    <span>Daytime share from when your appliances run: {touDayPct}%.</span>
                  ) : (
                    <>
                      <span>From when your appliances run, about {touDayPct}% is used while the sun is up.</span>
                      <button type="button" onClick={() => (setDaytimePct(touDayPct), setDayFromList(true))} style={{ minHeight: 32, padding: '4px 14px', borderRadius: 999, border: '1px solid var(--ke-accent-text)', background: 'transparent', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                        Use {touDayPct}%
                      </button>
                    </>
                  )
                ) : (
                  <span>
                    {tou.split.ok ? '' : tou.split.message} <a href="/my-energy" style={{ color: 'var(--ke-accent-text)' }}>Set when they run in My Energy</a>
                  </span>
                )}
              </p>
            )}
            {ev && (
              <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'flex-start' }} data-testid="solar-add-ev">
                <input type="checkbox" checked={addEv} disabled={!evMonthlyKwh} onChange={(e) => setAddEv(e.target.checked)} style={{ marginTop: 3 }} />
                <span>
                  {evMonthlyKwh ? (
                    <>
                      Add charging my {vehicleName(ev)} at home — about <strong style={{ color: 'var(--ke-ink-strong)' }}>{evMonthlyKwh.toLocaleString('en-JM')} kWh a month</strong> ({ev.kmPerWeek} km a week at {ev.specs.kwhPer100km!.value} kWh/100 km, from My Garage). Charging in the evening uses grid power unless you add a battery; charging at midday uses the sun.
                    </>
                  ) : (
                    <>Add your {vehicleName(ev)}’s weekly kilometres and energy use in My Garage to include its charging.</>
                  )}
                </span>
              </label>
            )}
            {tariffState.status === 'loading' ? (
              <p role="status" style={muted}>Checking the current JPS tariff…</p>
            ) : tariffState.failed ? (
              <LoadNotice status={tariffState.status} failure={tariffState.failure} what="today’s JPS tariff" then="Bill savings are left out until it loads." onRetry={tariffState.retry} testId="solar-tariff-state" />
            ) : !tariff ? (
              <p style={{ ...muted, margin: 0 }}>
                Bill savings will appear here once the current JPS residential tariff has been entered and approved by our team. Until then we show output only — we don’t guess prices.
              </p>
            ) : !usage.trim() ? (
              <p style={{ ...muted, margin: 0 }}>Enter your monthly kWh (on your JPS bill) to see savings.</p>
            ) : savings && !savings.ok ? (
              <p role="alert" style={muted}>{savings.message}</p>
            ) : savings?.ok ? (
              <>
                <p style={{ ...muted, margin: 0 }}>
                  About <strong style={{ color: 'var(--ke-ink-strong)' }}>J${fmt(savings.value.annualDaytime, 0)}–{fmt(savings.value.annualUpper, 0)} a year</strong>. The lower figure counts only the electricity you use while the sun is up; the higher one assumes every solar kWh replaces one you’d buy (for example with batteries or net billing).
                </p>
                {savings.value.annualDaytimeSurplusKwh > 0 && (
                  <p style={{ ...muted, fontSize: 12.5, margin: 0 }} data-testid="solar-self-use">
                    Of what the panels make, about <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(savings.value.annualDaytimeSelfUseKwh, 0)} kWh a year</strong> is used in your home while the sun is up (the lower saving). The other <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(savings.value.annualDaytimeSurplusKwh, 0)} kWh</strong> is surplus — it only saves money if a battery stores it or a JPS net-billing agreement credits it, so the lower figure leaves it out.
                  </p>
                )}
                {savings.value.annualExcessKwh > 0 && <p style={{ ...muted, fontSize: 12.5, margin: 0 }}>Even if you used every solar kWh yourself, the system would make about {fmt(savings.value.annualExcessKwh, 0)} kWh a year more than you use; its value depends on a JPS net-billing agreement and isn’t counted in either figure.</p>}
                <ul style={{ ...muted, fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
                  {savings.assumptions.map((a) => (
                    <li key={a.id}>{a.description}</li>
                  ))}
                </ul>
              </>
            ) : null}

            <h2 id="cost-title" style={{ ...h2, marginTop: 8 }}>What it could cost</h2>
            {priceState.status === 'loading' ? (
              <p role="status" style={muted}>Checking our price list…</p>
            ) : priceState.failed ? (
              <LoadNotice status={priceState.status} failure={priceState.failure} what="our installed price list" onRetry={priceState.retry} testId="solar-price-state" />
            ) : !priceRecord ? (
              <p style={{ ...muted, margin: 0 }}>A likely price range will appear here once our team has entered and approved current installed prices. We don’t guess prices — ask for a free quote below.</p>
            ) : !system ? (
              <p style={{ ...muted, margin: 0 }}>Pick or draw your roof to see a price range.</p>
            ) : cost && !cost.ok ? (
              <p role="alert" style={muted}>{cost.message}</p>
            ) : cost?.ok ? (
              <div data-testid="solar-cost" style={{ display: 'grid', gap: 8 }}>
                <StaleNote freshness={priceState.freshness} what="Our installed price list" />
                <p style={{ ...muted, margin: 0 }}>
                  About <strong style={{ color: 'var(--ke-ink-strong)' }}>J${fmt(cost.value.total.low, 0)}–{fmt(cost.value.total.high, 0)}</strong> fitted for {fmt(system.kwp, 1)} kWp.
                  {cost.value.paybackYears && (
                    <>
                      {' '}
                      Savings would repay it in roughly <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(cost.value.paybackYears.low, 1)}–{fmt(cost.value.paybackYears.high, 1)} years</strong>, before any loan interest.
                    </>
                  )}
                </p>
                <p style={{ ...muted, fontSize: 12.5, margin: 0 }}>
                  {priceRecord.data.basis}, checked {new Date(`${priceRecord.source.retrievedAt}T12:00:00Z`).toLocaleDateString('en-JM', { day: 'numeric', month: 'short', year: 'numeric' })}. {priceRecord.data.includes ? `${priceRecord.data.includes}. ` : ''}
                  {cost.warnings[0]}
                </p>
              </div>
            ) : null}
            {battery?.ok && battery.value.suggestedKwh > 0 && (savings?.ok || cost?.ok) && (
              <BatteryCompare
                suggested={battery.value.suggestedKwh}
                size={battery.value.batteryKwh}
                sizeText={batteryKwh}
                onSize={setBatteryKwh}
                shifted={battery.value.shiftedKwhPerYear}
                solar={{ saving: savings?.ok ? savings.value : null, cost: cost?.ok ? cost.value : null }}
                withBattery={{ saving: batterySavings?.ok ? batterySavings.value : null, cost: batteryCost?.ok ? batteryCost.value : null }}
                hasPrice={!!priceRecord}
                hasBatteryPrice={hasBatteryPrice}
              />
            )}
            {(savings?.ok || cost?.ok) && (
              <p style={{ ...muted, fontSize: 13, margin: 0 }}>
                {/* Cautious figures to plan repayments around: the top of the price range and the daytime-only saving. */}
                <a
                  href={`/financing?${new URLSearchParams({ ...(cost?.ok ? { price: String(Math.round(cost.value.total.high)) } : {}), ...(savings?.ok ? { saving: String(Math.round(savings.value.annualDaytime / 12)) } : {}) })}`}
                  style={{ color: 'var(--ke-accent-text)', fontWeight: 600, textDecoration: 'none' }}
                >
                  See what financing would cost each month →
                </a>
                {cost?.ok && <span> (uses the top of the range)</span>}
              </p>
            )}
          </section>

          {workings && production?.ok && (<><CalcReliability r={workingsReliability(workings, production?.warnings.length ?? 0)} /><CalcWorkings w={workings} testId="solar-workings" /></>)}
          <section style={{ ...card, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }} aria-label="Keep this estimate">
            <Btn
              variant="ghost"
              onClick={() => {
                const snap = snapshot()
                if (snap) window.open(`/solar/report#${encodeSnapshot(snap)}`, '_blank', 'noopener')
              }}
            >
              Printable report (save as PDF)
            </Btn>
            <Btn
              variant="ghost"
              onClick={() => {
                const snap = snapshot()
                if (!snap) return
                saveEstimate(snap)
                setSavedNote('Saved on this device — it shows in My Energy.')
              }}
            >
              Save to My Energy
            </Btn>
            {savedNote && <span role="status" style={{ ...muted, fontSize: 13 }}>{savedNote}</span>}
          </section>

          <QuoteForm roof={roof} survey={{ confidence: confidence?.level ?? 'low', checks: checks.filter((c) => c.status !== 'ok').map((c) => `${c.topic}: ${c.status}`), equipment: equipment.map((e) => `${e.count}× ${e.kind.replace('_', ' ')}`), sections: roof.source === 'measured' ? measuredRows.map((r) => `${r.l}×${r.w} m${isSloped(roofType) ? ` facing ${aspectText(r.facing)} at ${r.pitch}°` : ''}`) : siteNotes }} roofType={roofType} roofCondition={roofType === 'zinc' ? roofCondition : null} sizing={system} annualKwh={production?.ok ? production.value.annualKwh.base : null} usage={usage.trim() ? usageKwh : null} />
        </div>
      )}
      <p style={{ ...muted, fontSize: 12 }}>
        Estimates use calculator version {CALC_ENGINE_VERSION}. Roof outlines © OpenStreetMap contributors / Overture Maps Foundation. A site visit confirms shading, roof condition and structure before any quote.
      </p>
    </div>
  )
}

/** What the roof type means for getting panels — plain guidance, no promises; the site visit decides. */
function RoofNote({ type, condition }: { type: RoofType; condition: 'good' | 'worn' | 'unsure' }) {
  const box = { margin: 0, padding: '12px 14px', borderRadius: 12, background: 'rgba(255,200,87,.07)', border: '1px solid rgba(255,200,87,.25)', fontSize: 13.5, lineHeight: 1.55, color: 'var(--ke-dark-text)' } as const
  if (type === 'flat')
    return <p style={box}>Panels sit on tilted frames fixed to the slab. If the slab leaks, it should be sealed first — panels make the roof harder to reach later.</p>
  if (type === 'pitched')
    return <p style={box}>Panels follow the slope on rails fixed into the rafters, with flashing so the roof stays watertight.</p>
  return (
    <div style={{ ...box, display: 'grid', gap: 6 }}>
      <p style={{ margin: 0 }}>
        <strong>Zinc roofs can take panels.</strong> The rails are fixed through the sheets into the purlins or rafters with sealed fasteners, so what really matters is the wood or steel underneath — it has to be sound, strong enough, and held down well enough for hurricane winds. An installer checks this on a site visit.
      </p>
      {condition === 'worn' && (
        <p style={{ margin: 0 }}>
          Rusty or leaking zinc is normally replaced <em>before</em> panels go on: once they’re up, re-roofing means taking them off first. Plan for new sheets as part of the job.
        </p>
      )}
      {condition === 'unsure' && <p style={{ margin: 0 }}>Not sure what shape it’s in? We’ll look at the sheets and the structure on the visit.</p>}
      <p style={{ margin: 0, color: 'var(--ke-dark-text-muted)' }}>
        Renting, or sharing the roof with neighbours? The owner has to agree before anything is fixed to it. If the roof can’t take panels, a{' '}
        <Link href="/shop?category=stations" style={{ color: 'var(--ke-accent-text)', fontWeight: 600 }}>power station with portable solar panels</Link> needs no roof work.
      </p>
    </div>
  )
}

/** Solar only vs solar + battery: yearly saving, price and payback side by side. */
function BatteryCompare({ suggested, size, sizeText, onSize, shifted, solar, withBattery, hasPrice, hasBatteryPrice }: { suggested: number; size: number; sizeText: string; onSize: (v: string) => void; shifted: number; solar: { saving: SolarSavings | null; cost: InstallPriceOutput | null }; withBattery: { saving: SolarSavings | null; cost: InstallPriceOutput | null }; hasPrice: boolean; hasBatteryPrice: boolean }) {
  const J = (n: number) => `J$${fmt(Math.round(n / 1000) * 1000, 0)}`
  const range = (lo: number, hi: number) => (Math.abs(hi - lo) < 1000 ? J(lo) : `${J(lo)}–${fmt(Math.round(hi / 1000) * 1000, 0)}`)
  const col = (title: string, x: { saving: SolarSavings | null; cost: InstallPriceOutput | null }, note?: string) => (
    <div className="ke-solar-col">
      <strong>{title}</strong>
      <span>{x.saving ? <>{range(x.saving.annualDaytime, x.saving.annualUpper)} a year saved</> : 'Savings need the approved tariff'}</span>
      {hasPrice && <span>{x.cost ? <>{range(x.cost.total.low, x.cost.total.high)} fitted</> : note ?? '—'}</span>}
      {x.cost?.paybackYears && <span>Repays in about {fmt(x.cost.paybackYears.low, 1)}–{fmt(x.cost.paybackYears.high, 1)} years</span>}
    </div>
  )
  return (
    <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--ke-dark-hairline)', paddingTop: 12 }} data-testid="solar-battery">
      <h3 style={{ ...h2, fontSize: 16 }}>Add a battery?</h3>
      <p style={{ ...muted, margin: 0 }}>
        A battery stores midday output you don’t use and gives it back in the evening. For your use, about <strong style={{ color: 'var(--ke-ink-strong)' }}>{fmt(suggested, 1)} kWh</strong> would catch most of it (≈{fmt(shifted, 0)} kWh a year moved to the evening).
      </p>
      <div style={{ maxWidth: 240 }}>
        <label htmlFor="s-bat" style={label}>Battery size (usable kWh)</label>
        <input id="s-bat" style={input} inputMode="decimal" placeholder={`Suggested ${fmt(suggested, 1)}`} value={sizeText} onChange={(e) => onSize(e.target.value.replace(/[^\d.]/g, ''))} />
      </div>
      <div className="ke-solar-cmp">
        {col('Solar only', solar)}
        {col(`Solar + ${fmt(size, 1)} kWh battery`, withBattery, hasBatteryPrice ? undefined : 'Battery prices not entered yet')}
      </div>
      <p style={{ ...muted, fontSize: 12, margin: 0 }}>Battery round trip ≈90%. A savings battery isn’t automatically a storm-backup battery — check what it would run on Storm ready.</p>
    </div>
  )
}

function QuoteForm({ roof, survey, roofType, roofCondition, sizing, annualKwh, usage }: { roof: Roof; survey: { confidence: string; checks: string[]; equipment: string[]; sections: string[] }; roofType: RoofType; roofCondition: 'good' | 'worn' | 'unsure' | null; sizing: { modules: number; kwp: number } | null; annualKwh: number | null; usage: number | null }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [msg, setMsg] = useState<string | null>(null)

  async function send() {
    if (!sizing) return
    setState('sending')
    const res = await fetch('/api/solar/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        phone: phone || undefined,
        note: note || undefined,
        estimate: { lat: roof.center.lat, lng: roof.center.lng, parish: roof.parish, roofType, roofCondition, footprintM2: roof.areaM2, modules: sizing.modules, kwp: sizing.kwp, annualKwhBase: annualKwh, monthlyUsageKwh: usage, roofSource: roof.source, survey },
      }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      setState('error')
      setMsg(d.error ?? 'Could not send.')
      return
    }
    setState('sent')
    analytics.trackEnquiry('solar_estimate_quote')
  }

  if (state === 'sent')
    return (
      <section style={{ ...card, display: 'grid', gap: 8 }} role="status">
        <h2 style={h2}>
          <Sun size={18} aria-hidden /> Request sent
        </h2>
        <p style={{ ...muted, margin: 0 }}>Thanks — our team will contact you to arrange a site visit and a firm quote.</p>
      </section>
    )
  return (
    <section style={{ ...card, display: 'grid', gap: 10, alignContent: 'start' }} aria-labelledby="quote-title">
      <h2 id="quote-title" style={h2}>Get a quote</h2>
      <p style={{ ...muted, margin: 0 }}>We’ll send this estimate to our team and arrange a site visit.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }}>
        <div>
          <label htmlFor="q-name" style={label}>Name</label>
          <input id="q-name" style={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="q-email" style={label}>E-mail</label>
          <input id="q-email" style={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="q-phone" style={label}>Phone (optional)</label>
          <input id="q-phone" style={input} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </div>
      </div>
      <div>
        <label htmlFor="q-note" style={label}>Anything else? (optional)</label>
        <input id="q-note" style={input} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Btn onClick={send} disabled={!sizing || !name.trim() || !email.includes('@') || state === 'sending'}>
          <Send size={14} aria-hidden /> {state === 'sending' ? 'Sending…' : 'Request a quote'}
        </Btn>
        {msg && <span role="alert" style={muted}>{msg}</span>}
      </div>
    </section>
  )
}

const CSS = `
.ke-solar-cmp{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ke-solar-col{display:grid;gap:4px;align-content:start;padding:12px 14px;border-radius:14px;background:rgb(var(--ke-fg-rgb) / .035);border:1px solid rgb(var(--ke-fg-rgb) / .08);font-size:13.5px;color:var(--ke-dark-text-muted)}
.ke-solar-col strong{color:var(--ke-ink-strong);font-size:14px}
@media (max-width:520px){.ke-solar-cmp{grid-template-columns:1fr}}
.ke-solar-map{position:relative;height:clamp(460px,72vh,820px);border-radius:24px;overflow:hidden;background:#a7d3ee;box-shadow:0 18px 50px -20px rgba(0,0,0,.6)}
.ke-solar-lens{position:absolute;inset:0;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.ke-solar-lens.is-grab,.ke-solar-lens.is-grab *{cursor:grab!important}
.ke-solar-map.is-full,.ke-solar-map.is-full .ke-solar-lens{touch-action:none}.ke-solar-map button{touch-action:manipulation}
.ke-solar-map[data-view=satellite] .maplibregl-control-container{display:none}
.ke-solar-map[data-view=satellite] .ke-solar-dock{bottom:34px}
.ke-solar-tools span,.ke-solar-tools label{display:inline-flex;align-items:center;gap:6px;padding:0 6px;color:#1f1f23;font-weight:600;font-size:13.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.ke-solar-tools input{width:52px;height:34px;padding:0 6px;border:1px solid #9aa3a0;border-radius:9px;background:#fff;color:#1f1f23;font-size:16px}
.ke-solar-skeleton{position:absolute;inset:0;background:linear-gradient(100deg,rgb(var(--ke-fg-rgb) / 0) 30%,rgb(var(--ke-fg-rgb) / .35) 50%,rgb(var(--ke-fg-rgb) / 0) 70%) #cfe3ee;background-size:200% 100%;animation:ke-shimmer 1.4s linear infinite}
.ke-solar-dock{position:absolute;left:14px;right:14px;bottom:14px;z-index:4;display:grid;justify-items:start;gap:10px;pointer-events:none}.ke-solar-dock>*{pointer-events:auto}
.ke-solar-dock .ke-solar-hint{position:static;transform:none;justify-self:center}
.ke-solar-tools{display:flex;gap:6px;flex-wrap:wrap;padding:6px;border-radius:16px;background:rgb(255 255 255 / .88);box-shadow:0 8px 28px rgba(11,52,79,.28);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.ke-solar-tools button{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 12px;border-radius:11px;border:0;background:transparent;color:#1f1f23;font-weight:600;font-size:13.5px;cursor:pointer}
.ke-solar-tools button[aria-pressed=true]{background:#1f1f23;color:#fff}
.ke-solar-tools button.is-primary{background:#1767c9;color:#fff}
.ke-solar-tools button:disabled{opacity:.4;cursor:default}
.ke-solar-hint{position:absolute;left:50%;transform:translateX(-50%);bottom:76px;z-index:4;margin:0;padding:9px 16px;border-radius:18px;line-height:1.35;text-wrap:balance;background:rgba(31,31,35,.86);color:#fff;font-size:13.5px;font-weight:500;max-width:calc(100% - 28px);text-align:center}
.ke-solar-hint.is-go{display:inline-flex;align-items:center;gap:6px;border:0;padding:10px 18px;font-weight:600;font-size:14px;cursor:pointer;white-space:nowrap}
.ke-solar-how{list-style:none;counter-reset:s;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px 24px}
.ke-solar-how li{counter-increment:s;position:relative;padding-left:44px;font-size:14px;line-height:1.5;color:var(--ke-dark-text-muted)}
.ke-solar-how li::before{content:counter(s);position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--ke-green-400) 20%,transparent);color:var(--ke-accent-text);font-weight:700;font-size:14px}
.ke-solar-how strong{display:block;font-size:15.5px;color:var(--ke-ink-strong)}
.ke-solar-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.ke-chip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:transparent;color:var(--ke-dark-text);font-weight:600;font-size:13.5px;cursor:pointer}
.ke-chip[aria-pressed=true]{background:var(--ke-green-400);border-color:var(--ke-green-400);color:#0d1714}
.ke-use-line{position:absolute;left:0;right:0;border-top:1.5px dashed rgb(var(--ke-fg-rgb) / .6);z-index:1;pointer-events:none}
.ke-bars{position:relative;display:grid;grid-template-columns:repeat(12,1fr);gap:2px;height:140px;align-items:end;padding-top:18px}
.ke-bar{position:relative;display:grid;grid-template-rows:1fr auto;height:100%;align-items:end;cursor:default}
.ke-bar i{display:block;width:100%;background:var(--ke-green-400);border-radius:4px 4px 0 0;min-height:2px}
.ke-bar span{font-size:11px;color:var(--ke-dark-text-muted);text-align:center;padding-top:4px}
.ke-bar b{position:absolute;bottom:calc(100% + 2px);left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11.5px;font-weight:600;color:var(--ke-ink-strong);background:var(--ke-dark-card);border:1px solid var(--ke-dark-hairline);padding:3px 7px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .12s}
.ke-bar:hover b{opacity:1}
.ke-bar:hover i{filter:brightness(1.15)}

.ke-solar-map.is-full{position:fixed;inset:0;z-index:1000;height:auto;border-radius:0;box-shadow:none}
@media (min-width:601px){.ke-solar-map .maplibregl-ctrl-top-right{top:58px;right:4px}}
@media (max-width:600px){.ke-solar-map .maplibregl-ctrl-bottom-right,.ke-solar-map .maplibregl-ctrl-bottom-left{bottom:112px}}
@media (max-width:380px){.ke-solar-tools button{padding:0 6px!important;font-size:12px!important}}
.ke-solar-parts{display:flex;flex-wrap:wrap;gap:6px}
.ke-shape{display:grid;justify-items:center;gap:4px;min-width:92px;padding:10px 12px;border-radius:14px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:none;color:var(--ke-dark-text);font-weight:600;font-size:13px;cursor:pointer}
.ke-shape[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 18%,transparent);color:var(--ke-ink-strong)}
.ke-home{flex:1 0 40px;height:44px;border-radius:8px 8px 4px 4px;border:1px solid rgb(var(--ke-fg-rgb) / .25);background:rgb(var(--ke-fg-rgb) / .05);color:var(--ke-dark-text);font-weight:700;cursor:pointer}
.ke-home[aria-pressed=true]{background:var(--ke-green-400);border-color:var(--ke-green-400);color:#0d1714}
.ke-solar-views{position:absolute;top:14px;right:14px;z-index:5;display:flex;gap:8px;align-items:center}
.ke-solar-seg{display:flex;padding:4px;border-radius:14px;background:rgb(255 255 255 / .9);box-shadow:0 8px 28px rgba(11,52,79,.28)}
.ke-solar-seg button{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:#1f1f23;font-weight:600;font-size:13.5px;cursor:pointer}
.ke-solar-seg button[aria-pressed=true]{background:#1f1f23;color:#fff}
.ke-solar-full{display:grid;place-items:center;width:42px;height:42px;border:0;border-radius:14px;background:rgb(255 255 255 / .9);color:#1f1f23;box-shadow:0 8px 28px rgba(11,52,79,.28);cursor:pointer}
.ke-solar-src{position:absolute;left:14px;top:66px;z-index:5;display:flex;gap:2px;padding:3px;border-radius:10px;background:rgb(255 255 255 / .88);box-shadow:0 6px 20px rgba(11,52,79,.28)}
.ke-solar-src button{height:26px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:#1f1f23;font-size:12px;font-weight:600;cursor:pointer}
.ke-solar-src button[aria-pressed=true]{background:#1f1f23;color:#fff}
.ke-solar-alt{display:block;margin:10px auto 0;padding:8px 14px;border-radius:999px;border:1px solid rgb(255 255 255 / .5);background:transparent;color:#fff;font-weight:600;font-size:13px;cursor:pointer}
.ke-solar-gmsg{position:absolute;inset:0;z-index:1;display:grid;place-items:center;background:#1b2a24;color:#fff;font-size:14px;padding:20px;text-align:center}
@media (max-width:600px){.ke-solar-views{top:66px;right:8px}}
@keyframes ke-shimmer{from{background-position:150% 0}to{background-position:-50% 0}}
@media (max-width:600px){.ke-solar-dock{left:8px;right:8px;bottom:8px}.ke-solar-map[data-view=satellite] .ke-solar-dock{bottom:30px}.ke-solar-tools{width:100%;gap:0;padding:4px;flex-wrap:nowrap;justify-content:space-between}.ke-solar-tools button{padding:0 9px;gap:5px;font-size:12.5px;white-space:nowrap}.ke-solar-tools:has(>:nth-child(4)) button:not([aria-label]) svg{display:none}.ke-solar-gmsg{padding:130px 24px 76px}}
`
