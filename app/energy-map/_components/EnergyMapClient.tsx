'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { CircleCheck, CircleX, CircleHelp, Navigation, LocateFixed, Flag, Lock, Zap, Car, SlidersHorizontal } from 'lucide-react'
import { PARISHES, COVERAGE_LABEL, type CoverageState } from '@/lib/map/parishes'
import { DISPLAY_LABEL, type DisplayState, type GroupStatus } from '@/lib/map/status'
import { card, label, input, muted, h2, Btn } from '@/app/my-energy/_components/ui'
import ReportForm from './ReportForm'
import { stationSlug } from '@/lib/map/stationSlug'
import { embedPlaceUrl } from '@/lib/map/embed'
import { stationMarkerState } from '@/lib/map/openStyle'
import GoogleMapPanel, { type DiscoveredResults } from './maps/GoogleMapPanel'
import { GOOGLE_EMBED_KEY, GOOGLE_EMBED_ONLY } from './maps/googleKeys'
import type { MapStation, MapViewHandle } from './maps/types'
import { ChargePrice } from '@/components/energy/ChargePrice'
import type { OperatorPrice } from '@/lib/refdata/chargingPrice'
import { useMyVehicle, VehicleChip } from '@/components/garage/useMyVehicle'
import { ChargeEstimate, FitBadge } from '@/components/garage/ChargeEstimate'
import { stationFit } from '@/lib/vehicles/connectors'
import { plugsIn } from '@/lib/vehicles/vehicle'
import Glide from '@/components/motion/Glide'
import Handoff, { Bone } from '@/components/motion/Handoff'

// MapLibre touches window/WebGL — load it in the browser only.
const KingstonMap = dynamic(() => import('./maps/KingstonMap'), { ssr: false, loading: () => <div style={{ height: 'min(60vh, 520px)', borderRadius: 20, background: '#0b2634' }} /> })

type MapKind = 'kingston' | 'google' | 'list'
const MAP_TABS: { id: MapKind; label: string }[] = [
  { id: 'kingston', label: 'Our map' },
  { id: 'google', label: 'Google map' },
  { id: 'list', label: 'List only' },
]
const VIEW_KEY = 'ke-map-view-v1'

interface Group {
  id?: string
  connectorType: string
  currentType?: string
  maxPowerKw: number | null
  count: number | null
  status: GroupStatus | null
  /** Live operator price for this connector type, when it differs between connectors. */
  price?: OperatorPrice | null
}
interface Station {
  id: string
  name: string
  operator: { name: string; website: string | null; appInfo: string | null } | null
  parish: string
  address: string | null
  lat: number
  lng: number
  access: string
  accessNotes: string | null
  hours: string | null
  paymentNotes: string | null
  pricingNotes: string | null
  pricingObservedAt: string | null
  price: OperatorPrice | null
  closed: boolean
  verifiedAt: string | null
  sources: { sourceName: string; sourceType: string; verifiedAt: string | null }[]
  connectorGroups: Group[]
  statusSummary: string
  googlePlaceId?: string | null
}
interface Coverage {
  verifiedLocations: number | null
  parishes: { parish: string; name: string; state: CoverageState; reviewedAt: string | null }[]
  lastReviewedAt: string | null
  statement: string
}

const STATE_ICON: Record<DisplayState, typeof CircleCheck> = {
  available: CircleCheck,
  status_unknown: CircleHelp,
  out_of_service: CircleX,
}
const STATE_COLOR: Record<DisplayState, string> = {
  available: 'var(--ke-accent-text)',
  status_unknown: 'var(--ke-dark-text-muted)',
  out_of_service: 'var(--ke-danger-text)',
}
const ACCESS_LABEL: Record<string, string> = { public: 'Public', customers_only: 'Customers only', restricted: 'Restricted', private: 'Private', unknown: 'Access not confirmed' }


function StatusLine({ s }: { s: GroupStatus | null }) {
  if (!s) return <span style={muted}>Closed</span>
  // Anything unexpected (e.g. an older cached response) reads as unknown rather than breaking the page.
  const state: DisplayState = s.state in STATE_ICON ? s.state : 'status_unknown'
  const Icon = STATE_ICON[state]
  return (
    <span style={{ display: 'grid', gap: 2 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: STATE_COLOR[state], fontWeight: 600, fontSize: 13 }}>
        <Icon size={15} aria-hidden /> {DISPLAY_LABEL[state]}
      </span>
      <span style={{ ...muted, fontSize: 12.5 }}>{s.detail}</span>
    </span>
  )
}

function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

export default function EnergyMapClient() {
  const [stations, setStations] = useState<Station[]>([])
  const [coverage, setCoverage] = useState<Coverage | null>(null)
  const [loadError, setLoadError] = useState(false)
  /** Set when we're showing something other than the live registry: the server's last-known list, or this browser's last good copy. */
  const [degraded, setDegraded] = useState<{ kind: 'server_list' | 'browser_cache'; note: string } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [parish, setParish] = useState('')
  const [connector, setConnector] = useState('')
  const [current, setCurrent] = useState('')
  const [minKw, setMinKw] = useState('')
  const [publicOnly, setPublicOnly] = useState(true)
  // My Garage: show which chargers fit the car, and optionally only those (?fits=1 from the garage).
  const { vehicles, vehicle, setPick } = useMyVehicle((v) => plugsIn(v.powertrain))
  const [onlyFits, setOnlyFits] = useState(false)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('fits') === '1') setOnlyFits(true)
  }, [])
  const hasPorts = !!vehicle && !!(vehicle.acInlet || vehicle.dcInlet)
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null)
  const [geoMsg, setGeoMsg] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const filterCount = [parish, connector, current, minKw, !publicOnly, onlyFits].filter(Boolean).length
  const [reporting, setReporting] = useState<{ stationId?: string; name?: string } | null>(null)
  const [embedFor, setEmbedFor] = useState<string | null>(null)
  const [discovered, setDiscovered] = useState<DiscoveredResults | null>(null)
  const [mapKind, setMapKind] = useState<MapKind>('kingston')
  const mapView = useRef<MapViewHandle>(null)

  const [saveData, setSaveData] = useState(false)
  // Remember the chosen view in the address (?map=google|list) so it can be linked to. "List only"
  // is also remembered in this browser, and is the default when the browser asks to save data (audit §17.3).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('map')
    const sd = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    setSaveData(sd)
    let stored: string | null = null
    try { stored = localStorage.getItem(VIEW_KEY) } catch { /* storage off */ }
    if (q === 'google' || q === 'list') setMapKind(q)
    else if (stored === 'list' || (sd && stored !== 'map')) setMapKind('list')
  }, [])
  const chooseMap = useCallback((k: MapKind) => {
    setMapKind(k)
    try { localStorage.setItem(VIEW_KEY, k === 'list' ? 'list' : 'map') } catch { /* storage off */ }
    const url = new URL(window.location.href)
    if (k === 'kingston') url.searchParams.delete('map')
    else url.searchParams.set('map', k)
    window.history.replaceState(null, '', url)
  }, [])

  useEffect(() => {
    const qs = new URLSearchParams()
    if (parish) qs.set('parish', parish)
    if (connector) qs.set('connector', connector)
    if (current) qs.set('current', current)
    if (minKw) qs.set('minKw', minKw)
    if (publicOnly) qs.set('access', 'public')
    setLoading(true)
    const unfiltered = qs.toString() === ''
    const CACHE = 'ke-map-stations-v1'
    // Loading → live / last-known list / this browser's last good copy / failed (audit §24.3).
    fetch(`/api/map/stations?${qs}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        setStations(d.stations)
        setCoverage(d.coverage)
        setLoadError(false)
        if (d.degraded) {
          setDegraded({ kind: 'server_list', note: d.degraded.note })
        } else {
          setDegraded(null)
          if (unfiltered) {
            try { localStorage.setItem(CACHE, JSON.stringify({ savedAt: new Date().toISOString(), stations: d.stations, coverage: d.coverage })) } catch { /* storage off */ }
          }
        }
      })
      .catch(() => {
        let cached: { savedAt: string; stations: Station[]; coverage: Coverage } | null = null
        try { cached = JSON.parse(localStorage.getItem(CACHE) ?? 'null') } catch { cached = null }
        if (cached?.stations?.length) {
          setStations(parish ? cached.stations.filter((x) => x.parish === parish) : cached.stations)
          setCoverage(cached.coverage)
          setDegraded({ kind: 'browser_cache', note: `Showing the list as this browser last saw it, on ${new Date(cached.savedAt).toLocaleString('en-JM', { dateStyle: 'medium', timeStyle: 'short' })}. Charger status may have changed since.` })
          setLoadError(false)
        } else {
          setStations([])
          setLoadError(true)
        }
      })
      .finally(() => setLoading(false))
  }, [parish, connector, current, minKw, publicOnly, reloadKey])

  const connectorOptions = useMemo(() => [...new Set(stations.flatMap((s) => s.connectorGroups.map((g) => g.connectorType)))].sort(), [stations])
  const sorted = useMemo(() => {
    const list = hasPorts && onlyFits ? stations.filter((s) => stationFit(vehicle!, s.connectorGroups.map((g) => g.connectorType)) !== 'no') : stations
    return me ? [...list].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : list
  }, [stations, me, hasPorts, onlyFits, vehicle])

  const mapStations = useMemo<MapStation[]>(
    () =>
      sorted.map((s) => ({
        id: s.id,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        statusSummary: s.statusSummary,
        markerState: stationMarkerState(s.connectorGroups.map((g) => g.status?.state)),
        statusDetail: (() => {
          const state = stationMarkerState(s.connectorGroups.map((g) => g.status?.state))
          return s.connectorGroups.find((g) => g.status?.state === state)?.status?.detail ?? ''
        })(),
        subtitle: [s.operator?.name, PARISHES.find((p) => p.id === s.parish)?.name, s.address].filter(Boolean).join(' · '),
        connectorsLine: s.connectorGroups
          .map((g) => [g.connectorType, g.currentType, g.maxPowerKw != null ? `up to ${g.maxPowerKw} kW` : null, g.count != null ? `${g.count}×` : null].filter(Boolean).join(' · '))
          .join('  |  '),
        directionsUrl: directionsUrl(s.lat, s.lng),
        price: s.price,
        fitText: hasPorts ? { yes: 'Fits your car', check: 'Check the plug fits your car', no: 'Doesn’t fit your car' }[stationFit(vehicle!, s.connectorGroups.map((g) => g.connectorType))] : undefined,
        pricesByConnector: !s.price && s.connectorGroups.some((g) => g.price),
      })),
    [sorted, hasPorts, vehicle],
  )
  const showDetails = useCallback((id: string) => {
    setSelected(id)
    document.getElementById(`station-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

  const nearby = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeoMsg('Location is not available in this browser — choose a parish instead.')
      return
    }
    setGeoMsg('Finding your location…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setMe(p)
        setGeoMsg('Sorted by straight-line distance from you. Driving distance will differ — use Directions.')
        mapView.current?.focus(p, 12)
      },
      () => setGeoMsg('Location permission was not given. Parish and area search still work.'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }, [])

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{FILTER_CSS}</style>
      {/* One row of quick choices; everything else is behind Filters so the map comes first. */}
      <section style={{ display: 'grid', gap: 10 }} aria-label="Find a charger">
        <div className="ke-mf-row">
          <button type="button" className="ke-mf-chip" aria-pressed={!!me} onClick={nearby}><LocateFixed size={15} aria-hidden /> Near me</button>
          <button type="button" className="ke-mf-chip" aria-pressed={current === 'DC'} onClick={() => setCurrent(current === 'DC' ? '' : 'DC')}><Zap size={15} aria-hidden /> Fast (DC)</button>
          {hasPorts && <button type="button" className="ke-mf-chip" aria-pressed={onlyFits} onClick={() => setOnlyFits(!onlyFits)} data-testid="map-fits"><Car size={15} aria-hidden /> Fits my car</button>}
          <button type="button" className="ke-mf-chip" aria-expanded={showFilters} aria-controls="map-filters" onClick={() => setShowFilters((v) => !v)} data-testid="map-filters-toggle">
            <SlidersHorizontal size={15} aria-hidden /> Filters{filterCount ? ` (${filterCount})` : ''}
          </button>
          {filterCount > 0 && <button type="button" className="ke-mf-clear" onClick={() => (setParish(''), setConnector(''), setCurrent(''), setMinKw(''), setPublicOnly(true), setOnlyFits(false))}>Clear</button>}
        </div>
        {geoMsg && <span role="status" style={muted}>{geoMsg}</span>}
        {showFilters && (
          <div id="map-filters" style={{ ...card, display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(135px,1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label htmlFor="f-parish" style={label}>Parish</label>
            <select id="f-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
              <option value="">All parishes</option>
              {PARISHES.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-conn" style={label}>Connector</label>
            <select id="f-conn" style={input} value={connector} onChange={(e) => setConnector(e.target.value)}>
              <option value="">Any</option>
              {connectorOptions.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-cur" style={label}>AC / DC</label>
            <select id="f-cur" style={input} value={current} onChange={(e) => setCurrent(e.target.value)}>
              <option value="">Any</option>
              <option value="AC">AC</option>
              <option value="DC">DC (fast)</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-kw" style={label}>Minimum kW</label>
            <input id="f-kw" inputMode="decimal" style={input} value={minKw} onChange={(e) => setMinKw(e.target.value.replace(/[^\d.]/g, ''))} />
          </div>
          <label style={{ ...muted, display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={publicOnly} onChange={(e) => setPublicOnly(e.target.checked)} /> Public access only
          </label>
        </div>
        <p style={{ ...muted, margin: 0, fontSize: 12.5 }}>Chargers missing a filtered detail stay in the list and are marked unknown rather than hidden.</p>
          </div>
        )}
        <VehicleChip vehicles={vehicles} vehicle={vehicle} onPick={setPick} returnTo="/energy-map" emptyText="Add your EV in My Garage to see which chargers fit it and how long a charge takes." />
      </section>

      {reporting?.stationId && <ReportForm stationId={reporting.stationId} stationName={reporting.name} onClose={() => setReporting(null)} />}

      {/* Map — two independent views behind one tab bar */}
      <section aria-label="Map" style={{ display: 'grid', gap: 10 }}>
        <div role="tablist" aria-label="Choose a map" style={{ display: 'inline-flex', maxWidth: '100%', overflowX: 'auto', gap: 2, padding: 4, borderRadius: 999, background: 'var(--ke-dark-card)', border: '1px solid var(--ke-dark-hairline)', justifySelf: 'start' }}>
          <Glide />
          {MAP_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`map-tab-${t.id}`}
              aria-selected={mapKind === t.id}
              aria-controls={`map-panel-${t.id}`}
              onClick={() => chooseMap(t.id)}
              style={{
                border: 0,
                borderRadius: 999,
                padding: '8px clamp(10px, 3.2vw, 16px)',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                fontSize: 'clamp(12.5px, 3.5vw, 14px)',
                fontWeight: 600,
                background: mapKind === t.id ? 'var(--ke-green-400)' : 'transparent',
                color: mapKind === t.id ? '#0d1714' : 'var(--ke-dark-text)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`map-panel-${mapKind}`} aria-labelledby={`map-tab-${mapKind}`}>
          {mapKind === 'list' ? (
            <p data-testid="map-list-only" style={{ ...card, ...muted, margin: 0 }}>
              Showing the list only — no map is loaded, which saves data and works on any phone.{saveData ? ' (Chosen because your browser asked to save data.)' : ''} Every location below has directions and its details. <a href="#list-title" style={{ color: 'var(--ke-accent-text)' }}>Go to the list</a>
            </p>
          ) : mapKind === 'kingston' ? (
            <KingstonMap ref={mapView} stations={mapStations} selected={selected} onSelect={setSelected} onShowDetails={showDetails} parish={parish} me={me} onLocate={nearby} />
          ) : (
            <GoogleMapPanel ref={mapView} stations={mapStations} selected={selected} onSelect={setSelected} onShowDetails={showDetails} parish={parish} me={me} onLocate={nearby} onDiscovered={setDiscovered} />
          )}
        </div>
      </section>

      {/* Coverage — what we actually know, not a completeness claim */}
      <section style={{ ...card, display: 'grid', gap: 10 }} aria-labelledby="coverage-title">
        <h2 id="coverage-title" style={h2}>What this map covers</h2>
        <p style={{ ...muted, margin: 0 }}>
          {coverage?.verifiedLocations == null ? (
            <><strong style={{ color: 'var(--ke-ink-strong)' }}>Live count unavailable</strong> — the station registry can’t be reached right now.{' '}</>
          ) : (
            <><strong style={{ color: 'var(--ke-ink-strong)' }}>{coverage.verifiedLocations}</strong> verified location{coverage.verifiedLocations === 1 ? '' : 's'}.{' '}</>
          )}
          {coverage?.verifiedLocations == null ? '' : coverage?.statement ?? ''} {coverage?.lastReviewedAt ? `Last coverage review: ${new Date(coverage.lastReviewedAt).toLocaleDateString('en-JM')}.` : 'Parish coverage reviews have not started yet.'}
        </p>
        {coverage && (
          <details>
            <summary style={{ cursor: 'pointer', color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>Coverage by parish</summary>
            <ul style={{ ...muted, columns: 2, paddingLeft: 18, marginTop: 8 }}>
              {coverage.parishes.map((p) => (
                <li key={p.parish}>
                  {p.name}: {COVERAGE_LABEL[p.state]}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* Registry list */}
      <section aria-labelledby="list-title" style={{ display: 'grid', gap: 12 }}>
        <h2 id="list-title" style={h2}>{degraded ? 'Last-known locations' : 'Verified locations'}</h2>
        <Handoff ready={!loading} label="Loading charging locations" style={{ display: 'grid', gap: 12 }} skeleton={
          <div style={{ display: 'grid', gap: 12 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={card}>
                <Bone hand="name" w="46%" h={22} />
                <Bone hand="where" w="68%" h={14} style={{ marginTop: 8 }} />
                <Bone hand="status" w="36%" h={16} style={{ marginTop: 14 }} />
                <Bone hand="plugs" h={40} style={{ marginTop: 14 }} />
              </div>
            ))}
          </div>
        }>
        <div style={{ display: 'grid', gap: 12 }}>
        {degraded && (
          <div role="status" data-testid="map-degraded" style={{ ...card, borderColor: '#f4b942', display: 'grid', gap: 8 }}>
            <strong style={{ color: 'var(--ke-amber-text)' }}>Live station data is unavailable right now</strong>
            <p style={{ ...muted, margin: 0 }}>{degraded.note} Every charger is shown as “status unknown” — call ahead or check the operator’s app before you drive there.</p>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} style={{ justifySelf: 'start', background: 'none', border: '1px solid var(--ke-green-400)', color: 'var(--ke-accent-text)', borderRadius: 999, padding: '6px 14px', fontWeight: 600, cursor: 'pointer' }}>Try again</button>
          </div>
        )}
        {loadError && (
          <div role="alert" data-testid="map-error" style={{ ...card, display: 'grid', gap: 8 }}>
            <strong style={{ color: 'var(--ke-ink-strong)' }}>We couldn’t load charging locations</strong>
            <p style={{ ...muted, margin: 0 }}>This is a problem on our side — it doesn’t mean there are no chargers. Try again in a moment, or use the Google map tab above to search for “EV charging” near you.</p>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} style={{ justifySelf: 'start', background: 'none', border: '1px solid var(--ke-green-400)', color: 'var(--ke-accent-text)', borderRadius: 999, padding: '6px 14px', fontWeight: 600, cursor: 'pointer' }}>Try again</button>
          </div>
        )}
        {!loading && !loadError && sorted.length === 0 && (
          <p style={{ ...card, ...muted, margin: 0 }}>
            No verified locations match{parish || connector || current || minKw ? ' these filters' : ' yet'}. We only list chargers we have confirmed from a named source, so this does not mean there are none — if you know one, tell us below.
          </p>
        )}
        {sorted.map((s) => (
          <article id={`station-${s.id}`} key={s.id} style={{ ...card, outline: selected === s.id ? '2px solid var(--ke-green-400)' : 'none' }} aria-labelledby={`st-${s.id}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h3 id={`st-${s.id}`} data-hand="name" style={{ ...h2, fontSize: 18 }}>{s.name}</h3>
                <p data-hand="where" style={{ ...muted, margin: '4px 0 0' }}>
                  {[s.operator?.name, PARISHES.find((p) => p.id === s.parish)?.name, s.address].filter(Boolean).join(' · ')}
                  {me ? ` · ${distanceKm(me, s).toFixed(1)} km away (straight line)` : ''}
                </p>
              </div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, ...muted }}>
                {s.access === 'unknown' ? <CircleHelp size={14} aria-hidden /> : s.access !== 'public' && <Lock size={14} aria-hidden />} {ACCESS_LABEL[s.access] ?? s.access}
              </span>
            </div>
            <p data-hand="status" style={{ margin: '10px 0', color: 'var(--ke-ink-strong)', fontWeight: 600, fontSize: 14 }}>{s.statusSummary}</p>
            {vehicle && !s.closed && (
              <div style={{ display: 'grid', gap: 6, margin: '0 0 12px', padding: '10px 12px', borderRadius: 12, background: 'rgb(var(--ke-fg-rgb) / .03)' }}>
                {hasPorts && <FitBadge vehicle={vehicle} groups={s.connectorGroups} />}
                <ChargeEstimate vehicle={vehicle} groups={s.connectorGroups} price={s.price ?? s.connectorGroups.find((g) => g.price)?.price ?? null} />
              </div>
            )}
            <ul data-hand="plugs" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
              {s.connectorGroups.map((g, i) => (
                <li key={g.id ?? i} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,200px) 1fr', gap: 10 }}>
                  <span style={{ color: 'var(--ke-ink-strong)', fontSize: 13.5 }}>
                    {g.connectorType} {g.currentType ? `· ${g.currentType}` : ''}
                    <br />
                    <span style={muted}>
                      {g.maxPowerKw != null ? `up to ${g.maxPowerKw} kW` : 'power unknown'} · {g.count != null ? `${g.count} connector${g.count === 1 ? '' : 's'}` : 'count unknown'}
                    </span>
                  </span>
                  <StatusLine s={g.status} />
                  {g.price && (
                    <div style={{ ...muted, gridColumn: '1 / -1' }}>
                      <ChargePrice price={g.price} compact />
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {s.price && (
              <div style={{ ...muted, marginTop: 12 }}>
                <ChargePrice price={s.price} />
              </div>
            )}
            {(s.accessNotes || s.hours || s.paymentNotes || s.pricingNotes) && (
              <dl style={{ ...muted, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 12px', margin: '12px 0 0' }}>
                {s.hours && (<><dt>Hours</dt><dd style={{ margin: 0 }}>{s.hours}</dd></>)}
                {s.accessNotes && (<><dt>Access</dt><dd style={{ margin: 0 }}>{s.accessNotes}</dd></>)}
                {s.paymentNotes && (<><dt>Payment</dt><dd style={{ margin: 0 }}>{s.paymentNotes}</dd></>)}
                {s.pricingNotes && (<><dt>Pricing</dt><dd style={{ margin: 0 }}>{s.pricingNotes}{s.pricingObservedAt ? ` (as of ${new Date(s.pricingObservedAt).toLocaleDateString('en-JM')})` : ''}</dd></>)}
              </dl>
            )}
            <p style={{ ...muted, fontSize: 12, margin: '10px 0 0' }}>
              Source: {s.sources.map((x) => x.sourceName).join(', ') || 'Kingston Energies registry'}
              {s.verifiedAt ? ` · verified ${new Date(s.verifiedAt).toLocaleDateString('en-JM')}` : ''}
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              <a href={directionsUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>
                <Navigation size={14} aria-hidden /> Directions
              </a>
              {!s.id.startsWith('fallback-') && (
                <Link href={`/energy-map/station/${stationSlug(s)}`} style={{ color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>
                  Station page
                </Link>
              )}
              {s.operator?.website && (
                <a href={s.operator.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>
                  Operator site
                </a>
              )}
              {mapKind === 'google' && GOOGLE_EMBED_ONLY && (
                <button type="button" aria-expanded={embedFor === s.id} onClick={() => setEmbedFor(embedFor === s.id ? null : s.id)} style={{ background: 'none', border: 0, color: 'var(--ke-accent-text)', cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: 0 }}>
                  {embedFor === s.id ? 'Hide map' : 'Show map'}
                </button>
              )}
              <button type="button" onClick={() => setReporting({ stationId: s.id, name: s.name })} style={{ background: 'none', border: 0, color: 'var(--ke-dark-text-muted)', cursor: 'pointer', fontSize: 14, padding: 0 }}>
                Report a problem
              </button>
            </div>
            {embedFor === s.id && mapKind === 'google' && GOOGLE_EMBED_KEY && (
              <iframe
                title={`Map of ${s.name}`}
                src={embedPlaceUrl(GOOGLE_EMBED_KEY, s)}
                width="100%"
                height="280"
                style={{ border: 0, borderRadius: 14, marginTop: 12, display: 'block' }}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
          </article>
        ))}
        </div>
        </Handoff>
      </section>

      <section style={{ ...card, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ ...muted, fontSize: 14.5 }}>Know a charger that isn’t here?</span>
        <Btn variant="ghost" onClick={() => setReporting({})}><Flag size={14} aria-hidden /> Tell us about it</Btn>
      </section>
      {reporting && !reporting.stationId && <ReportForm onClose={() => setReporting(null)} />}

      {/* Google results — visually and textually separate from the registry */}
      {discovered && (
        <section aria-labelledby="google-title" style={{ display: 'grid', gap: 12 }}>
          <h2 id="google-title" style={h2}>Google Maps results for this area</h2>
          <p style={{ ...muted, margin: 0 }}>{discovered.limitNote} These are not yet verified by Kingston Energies.</p>
          {discovered.places.length === 0 && <p style={muted}>Google returned no charging locations for this area.</p>}
          {discovered.places.map((p) => (
            <article key={p.placeId} style={{ ...card, borderStyle: 'dashed' }}>
              <h3 style={{ ...h2, fontSize: 17 }}>{p.name}</h3>
              {p.address && <p style={{ ...muted, margin: '4px 0 8px' }}>{p.address}</p>}
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
                {p.connectorGroups.map((g, i) => (
                  <li key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,200px) 1fr', gap: 10 }}>
                    <span style={{ color: 'var(--ke-ink-strong)', fontSize: 13.5 }}>
                      {g.connectorType}
                      <br />
                      <span style={muted}>{g.maxPowerKw != null ? `up to ${g.maxPowerKw} kW` : 'power unknown'}</span>
                    </span>
                    <StatusLine s={g.status} />
                  </li>
                ))}
                {p.connectorGroups.length === 0 && <li style={muted}>No connector details returned.</li>}
              </ul>
              <div style={{ display: 'flex', gap: 12, marginTop: 10, alignItems: 'center' }}>
                <a href={p.googleMapsUri ?? directionsUrl(p.lat, p.lng)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ke-accent-text)', fontWeight: 600, fontSize: 14 }}>
                  Open in Google Maps
                </a>
                <span style={{ ...muted, fontSize: 12 }}>Data: Google Maps</span>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}

const FILTER_CSS = `
.ke-mf-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.ke-mf-chip{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:8px 14px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:var(--ke-dark-card);color:var(--ke-ink-strong);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.ke-mf-chip[aria-pressed=true],.ke-mf-chip[aria-expanded=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 16%,var(--ke-dark-card))}
.ke-mf-clear{min-height:42px;padding:8px 6px;border:0;background:none;color:var(--ke-accent-text);font:inherit;font-size:14px;font-weight:600;text-decoration:underline;cursor:pointer}
`
