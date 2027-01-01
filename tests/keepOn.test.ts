import { describe, expect, it } from 'vitest'
import { CATALOG, type ShopProduct } from '@/lib/catalog'
import { confirmedEvidence, isWrongSpec, withConfirmed } from '@/lib/catalogue/verifiedSpecs'
import { SPEC_FIELDS } from '@/lib/catalogue/evidence'
import { CONFIRMED_SPECS } from '@/lib/catalogue/verifiedSpecs'
import { energyText, planKeepOn } from '@/lib/home/keepOn'
import { connectorsOf } from '@/lib/shop/compat'

const shop: ShopProduct[] = CATALOG.map((p) => ({ ...p, stock: 5, inStock: true }))

describe('homepage "what do you want to keep on?"', () => {
  it('asks for something first', () => {
    expect(planKeepOn([], 6, shop)).toBeNull()
  })
  it('a phone is a small job for the cheapest power bank', () => {
    const p = planKeepOn(['phone'], 8, shop)!
    expect(p.needsWall).toBe(false)
    expect(p.needWh).toBeCloseTo(14.8, 1)
    expect(p.product?.cat).toBe('powerbanks')
    expect(p.product?.price).toBe(Math.min(...shop.filter((x) => x.cat === 'powerbanks').map((x) => x.price)))
  })
  it('never offers a USB-only product for things that need a wall outlet', () => {
    for (const id of ['router', 'fan', 'tv', 'fridge'] as const) expect(planKeepOn([id], 1, shop)!.product).toBeNull()
  })
  it('checks output as well as energy when an AC station is stocked', () => {
    const ac: ShopProduct = { ...shop[0], id: 'ac', cat: 'stations', name: 'AC station', spec: 'AC + USB-C', ports: undefined, variants: undefined, capWh: 1000, outputWatts: 120, price: 1 }
    expect(planKeepOn(['router', 'fan'], 4, [ac])!.product?.id).toBe('ac')
    expect(planKeepOn(['fridge'], 1, [ac])!.product).toBeNull() // 140 W is more than it can give
    expect(planKeepOn(['fan'], 24, [ac])!.product).toBeNull() // 1,440 Wh is more than it holds
  })
  it('sold-out products are not offered', () => {
    expect(planKeepOn(['phone'], 8, shop.map((p) => ({ ...p, inStock: false })))!.product).toBeNull()
  })
  it('longer outages need more energy', () => {
    expect(planKeepOn(['fan'], 12, shop)!.needWh).toBeGreaterThan(planKeepOn(['fan'], 6, shop)!.needWh)
    expect(energyText(1440)).toBe('1.4 kWh')
    expect(energyText(14.8)).toBe('15 Wh')
  })
})

describe('confirmed specifications', () => {
  it('only uses fields the spec sheet knows', () => {
    for (const c of Object.values(CONFIRMED_SPECS)) for (const f of Object.keys(c.values)) expect(SPEC_FIELDS[c.kind].map((d) => d.key)).toContain(f)
  })
  it('the listing agrees with the confirmed figures', () => {
    const anker = CATALOG.find((p) => p.id === 'st300')!
    expect(connectorsOf(anker)).toEqual(['USB-C', 'USB-A'])
    expect(anker.capWh).toBe(CONFIRMED_SPECS.st300.values.battery_energy_wh)
    const mag = CATALOG.find((p) => p.id === 'pbmag')!
    expect(mag.cap).toBe('12,000mAh')
  })
  it('an admin-verified record wins over ours', () => {
    const admin = { ...confirmedEvidence('st300').find((e) => e.field === 'weight_kg')!, id: 'admin', valueNum: 2.4 }
    expect(withConfirmed('st300', [admin]).filter((e) => e.field === 'weight_kg')).toEqual([admin])
  })
  it('replaces only the known-wrong database text', () => {
    expect(isWrongSpec('st300', 'PORTABLE POWER STATION · AC + USB-C')).toBe(true)
    expect(isWrongSpec('st300', 'Something staff wrote')).toBe(false)
    expect(isWrongSpec('pb10', 'PORTABLE POWER STATION · AC + USB-C')).toBe(false)
  })
})
