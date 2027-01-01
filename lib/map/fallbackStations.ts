import list from './data/station-list-2026-10-14.json'
import { deriveGroupStatus, stationStatusSummary } from './status'
import type { PublicStation } from './publicStations.server'

/**
 * Last-known station list (audit §17, KE-007). Used ONLY when the live
 * registry can't be read, so a failed request is never shown as "Jamaica has
 * zero chargers". It is the owner's list of 14 Oct 2026 (public listings, not
 * field-checked), limited to entries with connector details — the same ones
 * the importer publishes. Every connector's status is "unknown": nothing here
 * says a charger is working.
 */
export const FALLBACK_LIST_DATE = list.listDate
export const FALLBACK_NOTE = `Last-known list from ${list.listDate}, compiled from public listings and not field-checked. Live status is unavailable.`

interface ListStation {
  ref: number
  name: string
  operator: string | null
  address: string | null
  lat: number
  lng: number
  parish: string
  connectors?: { type: string; current: string | null; kw: number | null; count: number | null }[]
  hours?: string | null
  website?: string | null
}

export function fallbackStations(now = new Date()): PublicStation[] {
  return (list.stations as ListStation[])
    .filter((s) => s.connectors && s.connectors.length)
    .map((s) => {
      const groups = s.connectors!.map((c, i) => ({
        id: `fallback-${s.ref}-${i}`,
        connectorType: c.type,
        currentType: c.current,
        maxPowerKw: c.kw,
        count: c.count,
        portsShared: null,
        status: deriveGroupStatus(c.count, [], [], now),
        price: null,
      }))
      return {
        id: `fallback-${s.ref}`,
        name: s.name,
        operator: s.operator ? { name: s.operator, website: s.website ?? null, appInfo: null } : null,
        parish: s.parish,
        address: s.address,
        lat: s.lat,
        lng: s.lng,
        access: 'unknown',
        accessNotes: null,
        hours: s.hours ?? null,
        paymentNotes: null,
        pricingNotes: null,
        pricingObservedAt: null,
        price: null,
        closed: false,
        verifiedAt: null,
        updatedAt: new Date(`${list.listDate}T12:00:00Z`),
        googlePlaceId: null,
        sources: [{ sourceName: 'Owner’s station list (public listings)', sourceType: 'owner_list', verifiedAt: null, observedAt: new Date(`${list.listDate}T12:00:00Z`), url: null }],
        connectorGroups: groups,
        statusSummary: stationStatusSummary(groups.map((g) => ({ connectorType: g.connectorType, status: g.status }))),
      } as unknown as PublicStation
    })
}
