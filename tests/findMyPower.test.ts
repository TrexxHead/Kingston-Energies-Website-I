import { describe, it, expect } from 'vitest'
import { CATALOG, type ShopProduct } from '@/lib/catalog'
import { recommend, requiredMah, type Answers } from '@/lib/shop/recommend'

const catalog: ShopProduct[] = CATALOG.map((p) => ({ ...p, stock: 10, inStock: true }))
const base: Answers = { goal: 'phone', devices: ['usbc_phone'], atOnce: 1, duration: 'day', portable: true, budget: null, fast: false, emergency: false, needAc: 'no', hasSolar: 'none' }

describe('Find My Power recommendations (audit §5.4)', () => {
  it('returns up to three distinct picks with reasons, stock, performance and limits', () => {
    const r = recommend(base, catalog)
    expect(r.noFit).toBeNull()
    expect(r.picks.length).toBeGreaterThanOrEqual(1)
    expect(new Set(r.picks.map((p) => p.product.id)).size).toBe(r.picks.length)
    for (const p of r.picks) {
      expect(p.product.cat).toBe('powerbanks')
      expect(p.why.length).toBeGreaterThan(0)
      expect(p.stock).toMatch(/stock|Sold out/)
      expect(p.performance).toMatch(/full charges/)
    }
  })
  it('respects the budget and says so honestly when nothing fits it', () => {
    const r = recommend({ ...base, budget: 6000 }, catalog)
    expect(r.picks.every((p) => p.product.price <= 6000)).toBe(true)
    const none = recommend({ ...base, budget: 1000 }, catalog)
    expect(none.picks).toEqual([])
    expect(none.noFit?.reason).toMatch(/closest/i)
  })
  it('refuses to recommend for a fridge: nothing stocked has an AC outlet', () => {
    const r = recommend({ ...base, goal: 'outage', devices: ['fridge'], needAc: 'yes' }, catalog)
    expect(r.picks).toEqual([])
    expect(r.noFit?.reason).toMatch(/AC outlet/)
  })
  it('a stocked station with too little AC output is still refused for a fridge', () => {
    const small: ShopProduct = { ...catalog.find((p) => p.id === 'st300')!, id: 'small-ac', name: 'Small AC station', spec: 'AC + USB-C', outputWatts: 87 }
    const r = recommend({ ...base, goal: 'outage', devices: ['fridge'], needAc: 'yes' }, [...catalog, small])
    expect(r.picks).toEqual([])
    expect(r.noFit?.reason).toMatch(/87 W/)
  })
  it('a phone-only outage gets USB picks, including the Anker, described as USB only', () => {
    const r = recommend({ ...base, goal: 'outage', devices: ['usbc_phone', 'tablet'], needAc: 'unsure', portable: false, duration: 'days', atOnce: 2 }, catalog)
    expect(r.picks.length).toBeGreaterThan(0)
    const anker = r.picks.find((p) => p.product.id === 'st300')
    expect(anker?.performance).toMatch(/USB ports/)
    expect(anker?.limits.join(' ')).toMatch(/No AC outlet/)
  })
  it('a Wi-Fi router needs a wall outlet, which the USB-only Anker does not have', () => {
    const r = recommend({ ...base, goal: 'outage', devices: ['router'], needAc: 'unsure', portable: false }, catalog)
    expect(r.picks).toEqual([])
    expect(r.noFit?.reason).toMatch(/AC outlet/)
  })
  it('Lightning iPhones get the Lightning cable as an accessory unless the pack is MagSafe', () => {
    const r = recommend({ ...base, devices: ['lightning_phone'] }, catalog)
    for (const p of r.picks) {
      const magsafe = /magsafe|magnetic/i.test(`${p.product.spec} ${p.product.ports}`)
      if (!magsafe) expect(p.accessories.map((a) => a.product.id)).toContain('cmp-lgt')
    }
  })
  it('required capacity scales with devices and days', () => {
    expect(requiredMah({ ...base, devices: ['usbc_phone', 'tablet'], atOnce: 2, duration: 'days' })).toBeGreaterThan(requiredMah(base) * 3)
  })
})
