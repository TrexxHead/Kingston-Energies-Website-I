import { describe, it, expect } from 'vitest'
import { CATALOG, type ShopProduct } from '@/lib/catalog'
import { parseShopQuery, applyIntent, intentReason, needsOutlet } from '@/lib/shop/intent'
import { connectorsOf, deviceEnds, deviceFromText } from '@/lib/shop/compat'

const products: ShopProduct[] = CATALOG.map((p) => ({ ...p, stock: 5, inStock: true }))
const ids = (q: string) => applyIntent(products, parseShopQuery(q)).map((p) => p.id)

describe('needs-based shop search (audit §5.1)', () => {
  it('charger for iPhone 15 → USB-C chargers and cables, not the Lightning ones', () => {
    const r = ids('Charger for iPhone 15')
    expect(r).toContain('ch20')
    expect(r).not.toContain('ch21')
    expect(r).not.toContain('cmp-lgt')
    expect(parseShopQuery('Charger for iPhone 15').understood.join(' ')).toMatch(/iPhone 15 \(USB-C\)/)
  })
  it('charger for iPhone 13 → Lightning charger first-class, USB-C brick allowed', () => {
    const r = ids('charger for iphone 13')
    expect(r).toContain('ch21')
    expect(r).toContain('cmp-lgt')
    expect(r).not.toContain('chcab')
  })
  it('power bank under J$6,000 → only power banks at or below the price', () => {
    const r = applyIntent(products, parseShopQuery('Power bank under J$6,000'))
    expect(r.length).toBeGreaterThan(0)
    expect(r.every((p) => p.cat === 'powerbanks' && p.price <= 6000)).toBe(true)
  })
  it('Wi-Fi or a refrigerator needs a wall outlet → nothing without one is offered', () => {
    const i = parseShopQuery('Something to keep my Wi-Fi working')
    expect(i.need).toBe('backup')
    expect(needsOutlet(i)).toBe(true)
    // st300 (Anker 548) has USB ports only.
    expect(ids('Something to keep my Wi-Fi working')).toEqual([])
    expect(ids('Power station for a refrigerator')).toEqual([])
  })
  it('a station with a wall outlet is offered for a refrigerator', () => {
    const ac = { ...products.find((p) => p.id === 'st300')!, id: 'ac1', name: 'AC station', spec: 'AC OUTLET · USB-C', ports: 'AC outlet, USB-C' }
    expect(applyIntent([...products, ac], parseShopQuery('Power station for a refrigerator')).map((p) => p.id)).toEqual(['ac1'])
  })
  it('backup with no appliance named still shows the USB station, and says it has no outlet', () => {
    const i = parseShopQuery('backup for an outage')
    const st = applyIntent(products, i).find((p) => p.id === 'st300')!
    expect(intentReason(st, i)).toMatch(/no wall outlet/)
  })
  it('charger for a Samsung S24 → USB-C only', () => {
    const r = ids('Charger for a Samsung S24')
    expect(r).toContain('ch20')
    expect(r).not.toContain('ch21')
  })
  it('plain product names still work as before (no intent)', () => {
    expect(parseShopQuery('Charmast').understood).toEqual([])
  })
  it('connector facts come from the listing', () => {
    expect(connectorsOf({ name: 'Anker Power Station', spec: 'PORTABLE POWER STATION · AC + USB-C', ports: undefined })).toEqual(['USB-C', 'AC outlet'])
    expect(deviceEnds({ name: 'USB-C to Lightning Cable', spec: '6FT', ports: undefined })).toEqual(['Lightning'])
    expect(deviceFromText('iphone 14 pro')?.connector).toBe('Lightning')
  })
})

import { specSheet, backupPrefill, powerFit, prefillQuery, NOT_CONFIRMED, STORE_COVER } from '@/lib/catalogue/specSheet'
import type { EvidenceRecord } from '@/lib/catalogue/evidence'

const ev = (field: string, valueNum: number | null, valueText: string | null, reviewState: EvidenceRecord['reviewState'] = 'verified', sourceType: EvidenceRecord['sourceType'] = 'manufacturer_doc'): EvidenceRecord =>
  ({ id: field + reviewState, field, valueNum, valueText, unit: null, sourceType, sourceUrl: null, reviewState, verifiedAt: null, expiresAt: null })

describe('product spec sheet (audit §5.2)', () => {
  const now = new Date('2026-12-18')
  it('unknown fields stay unknown; listing claims are never promoted', () => {
    const rows = specSheet('power_station', [ev('ac_continuous_w', 300, null, 'unverified', 'listing_claim')], now)
    expect(rows.find((r) => r.key === 'ac_continuous_w')?.value).toBeNull()
    expect(rows.find((r) => r.key === 'local_warranty')?.value).toBe(STORE_COVER)
    expect(NOT_CONFIRMED).toBe('Not yet confirmed')
  })
  it('verified figures show, with a usable-energy range and surge duration', () => {
    const e = [ev('battery_energy_wh', 1024, null), ev('ac_continuous_w', 1800, null), ev('ac_surge_w', 2400, null)]
    const rows = specSheet('power_station', e, now)
    expect(rows.find((r) => r.key === 'usable_estimate')?.value).toMatch(/About 660–830 Wh \(estimate\)/)
    expect(rows.find((r) => r.key === 'ac_surge_w')?.value).toMatch(/duration not yet confirmed/)
    const p = backupPrefill(e, now)
    expect(prefillQuery(p, 'X')).toBe('product=X&wh=1024&basis=nominal&cont=1800&surge=2400')
    const fit = powerFit(p)
    expect(fit.find((f) => f.name.startsWith('Refrigerator'))?.verdict).toBe('check')
    expect(fit.find((f) => f.name.startsWith('Electric kettle'))?.verdict).toBe('yes')
  })
  it('nothing is listed as runnable until continuous output is verified', () => {
    expect(powerFit(backupPrefill([], now))).toEqual([])
  })
})
