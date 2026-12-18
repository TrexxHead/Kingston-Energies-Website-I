import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { PARISHES, isParishId, type CoverageState } from '@/lib/map/parishes'
import { loadPublicStations, type PublicStation } from '@/lib/map/publicStations.server'
import { fallbackStations, FALLBACK_NOTE, FALLBACK_LIST_DATE } from '@/lib/map/fallbackStations'

/**
 * GET /api/map/stations — published registry stations with source metadata
 * and derived status, plus the coverage summary the page must show instead
 * of any claim of national completeness. Filters: parish, connector,
 * current (AC|DC), minKw, access (access=public keeps 'unknown' access, shown
 * as not confirmed). Stations with unknown values for a filter
 * are kept when includeUnknown=1 (the default) and flagged.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const parish = url.searchParams.get('parish')
  const connector = url.searchParams.get('connector')
  const current = url.searchParams.get('current')
  const minKw = Number(url.searchParams.get('minKw') ?? '') || null
  const access = url.searchParams.get('access')
  const includeUnknown = url.searchParams.get('includeUnknown') !== '0'

  // If the registry can't be read, answer with the last-known list, clearly
  // marked — never an empty list that reads as "no chargers in Jamaica".
  let degraded: { reason: 'registry_unavailable'; note: string; listDate: string } | null = null
  let stations: PublicStation[]
  let coverage: Awaited<ReturnType<typeof prisma.mapCoverageReview.findMany>> = []
  try {
    ;[stations, coverage] = await Promise.all([
      loadPublicStations({ ...(parish && isParishId(parish) ? { parish } : {}), ...(access ? { access: access === 'public' ? { in: ['public', 'unknown'] } : access } : {}) }),
      prisma.mapCoverageReview.findMany(),
    ])
  } catch (err) {
    console.error('[map] registry unavailable, serving last-known list:', err)
    degraded = { reason: 'registry_unavailable', note: FALLBACK_NOTE, listDate: FALLBACK_LIST_DATE }
    stations = fallbackStations().filter((s) => !parish || s.parish === parish)
  }
  const result = stations
    .filter((s) => {
      const keep = (vals: (string | number | null)[], test: (v: string | number) => boolean) =>
        vals.some((v) => v != null && test(v)) || (includeUnknown && vals.every((v) => v == null))
      if (connector && !keep(s.connectorGroups.map((g) => g.connectorType), (v) => String(v).toLowerCase() === connector.toLowerCase())) return false
      if (current && !keep(s.connectorGroups.map((g) => g.currentType), (v) => v === current)) return false
      if (minKw && !keep(s.connectorGroups.map((g) => g.maxPowerKw), (v) => Number(v) >= minKw)) return false
      return true
    })

  const byParish = new Map(coverage.map((c) => [c.parish, c]))
  return NextResponse.json(
    {
      stations: result,
      degraded,
      coverage: {
        verifiedLocations: degraded ? null : stations.filter((s) => !s.closed).length,
        parishes: PARISHES.map((p) => {
          const c = byParish.get(p.id)
          return { parish: p.id, name: p.name, state: (c?.state ?? 'unreviewed') as CoverageState, reviewedAt: c?.reviewedAt ?? null, sourcesReviewed: c?.sourcesReviewed ?? [] }
        }),
        lastReviewedAt: coverage.reduce<Date | null>((a, c) => (c.reviewedAt && (!a || c.reviewedAt > a) ? c.reviewedAt : a), null),
        statement: 'Locations we have verified from named sources. This is not a complete census of every charger in Jamaica.',
      },
    },
    { headers: { 'Cache-Control': degraded ? 'no-store' : 'public, max-age=60' } },
  )
}
