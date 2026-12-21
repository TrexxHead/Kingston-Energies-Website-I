/**
 * Audit regression tests, second set (17 Dec 2026, §25: KE-011, KE-018,
 * KE-021, KE-022, KE-023, KE-025). Named after the audit IDs. Run in CI.
 */
import { describe, it, expect } from 'vitest'
import { CATALOG, type Product } from '@/lib/catalog'
import { buildLineIndex, reviewLines, lineMessage, hasIssue } from '@/lib/cartReview'
import { resolveVariants, variantLineName, parseVariantLine, variantSpec, isBaseVariant } from '@/lib/shop/variants'
import { freshness, NHC_UPDATE_STALE_HOURS } from '@/lib/storm/freshness'
import { mergeProfiles, EMPTY_PROFILE, type EnergyProfile, type ProfileDevice } from '@/lib/energy/profileSchema'
import { coverDay } from '@/lib/energy/engine/systemDesign'
import { estimateProduction, estimateSavings } from '@/lib/energy/engine/solar'
import type { TariffVersion } from '@/lib/energy/engine/tariff'
import { loanDetail, solarInvestment } from '@/lib/energy/engine/finance'
import { loanScheduleCsv, loanYearRows, parseCsv, solarWorthCsv, worthCell, WORTH_MEASURES, jmd } from '@/lib/exports/csv'
import { workingsText, buildWorkings } from '@/lib/energy/workings'

const charmast = CATALOG.find((c) => c.id === 'pb10') as Product
const money = (n: number) => `J$${n}`

describe('audit regression (§25), second set', () => {
  it('KE-011 a variant change gives the right price, stock and specs', () => {
    const [small, big] = charmast.variants!
    expect(isBaseVariant(charmast, small)).toBe(true)
    expect(isBaseVariant(charmast, big)).toBe(false)
    // An admin price (or sale) on the product applies to the size it describes, not the bigger one.
    const resolved = resolveVariants(charmast, 5_200)!
    expect(resolved.map((v) => v.price)).toEqual([5_200, big.price])
    // Specs: only the capacity changes.
    expect(variantSpec(charmast, big)).toBe(charmast.spec.replace('10,400MAH', '20,000MAH'))
    expect(variantSpec(charmast, small)).toBe(charmast.spec)
    // The cart line name round-trips.
    expect(parseVariantLine(variantLineName(charmast.name, big))).toEqual({ baseName: charmast.name, label: big.label })

    // Checkout accepts both sizes at their own prices (it used to refuse any variant line),
    // and the base size carries the product's stock while the other size's stock is unknown.
    const index = buildLineIndex(CATALOG, [{ name: charmast.name, price: 5_500, salePrice: 5_200, stock: 3, catalogId: 'pb10' }])
    const lines = reviewLines(
      [
        { name: variantLineName(charmast.name, small), price: 5_200, qty: 1 },
        { name: variantLineName(charmast.name, big), price: big.price, qty: 9 },
      ],
      index,
    )
    expect(lines[0]).toMatchObject({ issues: [], price: 5_200, available: 3 })
    expect(lines[1]).toMatchObject({ issues: [], price: big.price, available: null })
    // A renamed product row still resolves its variants through the catalog link.
    const renamed = buildLineIndex(CATALOG, [{ name: 'Charmast Slim', price: 5_500, salePrice: null, stock: 1, catalogId: 'pb10' }])
    expect(reviewLines([{ name: 'Charmast Slim (20,000mAh)', price: big.price, qty: 1 }], renamed)[0].issues).toEqual([])
  })

  it('KE-022 when a product sells out or its price changes, the cart says so before purchase', () => {
    const name = CATALOG[1].name
    const index = buildLineIndex(CATALOG, [{ name, price: 9_000, salePrice: null, stock: 0 }])
    const [line] = reviewLines([{ name, price: CATALOG[1].price, qty: 1 }], index)
    expect(line.issues).toEqual(['sold_out', 'price_changed'])
    expect(lineMessage(line, money)).toMatch(/Sold out/)
    expect(lineMessage(line, money)).toMatch(/now J\$9000/)
    // Fewer left than in the cart.
    const short = reviewLines([{ name, price: 9_000, qty: 4 }], buildLineIndex(CATALOG, [{ name, price: 9_000, salePrice: null, stock: 2 }]))
    expect(short[0].issues).toEqual(['short'])
    expect(lineMessage(short[0], money)).toMatch(/Only 2 left/)
    // A product that isn't tracked in stock is never treated as sold out.
    const untracked = reviewLines([{ name, price: CATALOG[1].price, qty: 50 }], buildLineIndex(CATALOG, []))
    expect(untracked[0].issues).toEqual([])
    // Something no longer sold.
    const gone = reviewLines([{ name: 'Discontinued thing', price: 100, qty: 1 }], index)
    expect(gone[0].issues).toEqual(['unknown'])
    expect(hasIssue(gone, 'unknown')).toBe(true)
  })

  it('KE-018 stale storm data shows its age and a warning', () => {
    const now = new Date('2026-09-10T18:00:00Z')
    const fresh = freshness('2026-09-10T15:00:00Z', now)
    expect(fresh).toEqual({ hours: 3, stale: false, ago: '3 hours ago' })
    const old = freshness('2026-09-10T09:00:00Z', now)
    expect(old.stale).toBe(true)
    expect(old.hours).toBeGreaterThanOrEqual(NHC_UPDATE_STALE_HOURS)
    expect(freshness('2026-09-07T18:00:00Z', now).ago).toBe('3 days ago')
    // A time that can't be read is unknown — never "fresh".
    expect(freshness('not a date', now)).toEqual({ hours: null, stale: false, ago: null })
  })

  it('KE-021 a guest who signs in keeps their profile, merged without duplicates', () => {
    const fridge: ProfileDevice = { clientId: 'dev_1', name: 'Fridge', category: 'refrigeration', quantity: 1, load: { kind: 'steady', watts: { value: 150, basis: 'manufacturer' }, hoursPerDay: { value: 10, basis: 'assumed' } }, motorLoad: true }
    const guest: EnergyProfile = { version: 1, properties: [{ clientId: 'p_g', name: 'Home', kind: 'home', devices: [fridge], scenarios: [] }] }
    const account = mergeProfiles(EMPTY_PROFILE, guest).profile
    // Same equipment entered again as a guest on another browser (new ids) — nothing doubles.
    const again: EnergyProfile = { ...guest, properties: [{ ...guest.properties[0], clientId: 'p_other', devices: [{ ...fridge, clientId: 'dev_other' }] }] }
    const merged = mergeProfiles(account, again)
    expect(merged.profile.properties).toHaveLength(1)
    expect(merged.profile.properties[0].devices).toHaveLength(1)
    expect(merged.skippedDuplicates).toBe(1)
    // And merging the same browser twice changes nothing.
    expect(mergeProfiles(merged.profile, again).profile.properties[0].devices).toHaveLength(1)
  })

  it('KE-023 when solar exceeds demand, surplus is kept apart from self-use', () => {
    // 20 kWh made, 10 kWh used (half at night), no battery.
    const noBattery = coverDay(20_000, 10_000, 0.5, 0)
    expect(noBattery.directWh).toBe(5_000)
    expect(noBattery.fromBatteryWh).toBe(0)
    expect(noBattery.surplusWh).toBe(15_000)
    expect(noBattery.share).toBeCloseTo(0.5)
    // With a 5 kWh battery: 5 kWh direct, 5 kWh back from the battery (5.56 kWh in), the rest surplus.
    const withBattery = coverDay(20_000, 10_000, 0.5, 5_000)
    expect(withBattery.fromBatteryWh).toBe(5_000)
    expect(withBattery.surplusWh).toBeCloseTo(20_000 - 5_000 - 5_000 / 0.9)
    expect(withBattery.directWh + withBattery.fromBatteryWh / 0.9 + withBattery.surplusWh).toBeCloseTo(20_000)
    // Bill savings count only what's used; the surplus is reported, not valued.
    const t: TariffVersion = {
      id: 't', name: 'TEST', geography: 'Test', customerClass: 'Test', effectiveFrom: '2026-01-01', effectiveTo: null,
      source: { title: 'test', retrievedAt: '2026-01-01' }, reviewStatus: 'approved', currency: 'JMD',
      components: [{ kind: 'energy_blocks', label: 'Energy', blocks: [{ upToKwh: null, ratePerKwh: 50 }] }],
    }
    const p = estimateProduction(5, { annual: 1_500, monthly: Array(12).fill(125), annualSd: null, tiltDeg: 15, aspectDeg: 0, lossPct: 14, source: 'test' })
    if (!p.ok) throw new Error(p.message)
    const s = estimateSavings(t, p.value, [300], 0.4, '2026-12-01')
    if (!s.ok) throw new Error(s.message)
    const produced = p.value.monthlyKwh.reduce((a, b) => a + b, 0)
    expect(s.value.annualDaytimeSelfUseKwh).toBeCloseTo(12 * 120)
    expect(s.value.annualDaytimeSelfUseKwh + s.value.annualDaytimeSurplusKwh).toBeCloseTo(produced)
    expect(s.value.annualDaytime).toBeCloseTo(s.value.annualDaytimeSelfUseKwh * 50)
  })

  it('KE-025 downloads match what the page shows', () => {
    const r = loanDetail({ price: 1_100_000, deposit: 100_000, annualRatePct: 12, termMonths: 60, fees: [{ label: 'Processing', basis: 'percent', value: 1, when: 'upfront' }], lifeInsurancePctPerYear: 0.6 })
    if (!r.ok) throw new Error(r.message)
    const v = r.value
    const rows = parseCsv(loanScheduleCsv(v, 100_000))
    const find = (label: string) => rows.find((x) => x[0] === label)?.[1]
    // Headline figures as the page shows them (whole J$).
    expect(Number(find('Each month (J$)'))).toBe(jmd(v.monthlyOutgoing))
    expect(Number(find('Interest (J$)'))).toBe(jmd(v.totalInterest))
    expect(Number(find('Fees & insurance (J$)'))).toBe(jmd(v.totalFees + v.totalInsurance))
    expect(Number(find('Cash needed at the start (J$)'))).toBe(jmd(100_000 + v.upfrontCash))
    // Every month is there, and the totals row adds up to the page's interest.
    const months = rows.filter((x) => /^\d+$/.test(x[0]) && x.length === 8)
    expect(months).toHaveLength(v.schedule.length)
    const total = rows.find((x) => x[0] === 'Total')!
    expect(Math.round(Number(total[2]))).toBe(jmd(v.totalInterest))
    // The year rows are exactly the page's year table.
    const yearHeader = rows.findIndex((x) => x[0] === 'Year')
    const yearRows = rows.slice(yearHeader + 1).filter((x) => x.length === 6)
    expect(yearRows.map((x) => x.map(Number))).toEqual(loanYearRows(v.schedule).map((y) => [y.year, jmd(y.youPay), jmd(y.interest), jmd(y.principal), jmd(y.feesAndInsurance), jmd(y.balance)]))

    // Cash vs finance: the comparison and price-change rows read the same as the page's cells.
    const inv = solarInvestment({ price: 1_200_000, monthlySaving: 20_000, years: 10, discountRatePct: 8 })
    if (!inv.ok) throw new Error(inv.message)
    const csv = parseCsv(solarWorthCsv({ price: 1_200_000, savingPerMonth: 20_000, years: 10, priceChangePct: 0, result: inv.value, hasLoan: false, sensitivity: [{ pc: 3, cashNet: 123_456.7, cashPayback: 5, financeNet: null }], assumptions: inv.assumptions.map((a) => a.description) }))
    const pageMoney = (n: number) => String(jmd(n))
    for (const [label, k] of WORTH_MEASURES) {
      const row = csv.find((x) => x[0] === label)!
      expect(row[1]).toBe(worthCell(inv.value.cash, k, pageMoney, (n) => `${Math.round(n * 10) / 10}%`))
    }
    expect(csv.find((x) => x[0] === '+3% a year')).toEqual(['+3% a year', '123457', 'Year 5'])

    // "Copy these workings" carries every figure the panel lists.
    const w = buildWorkings({ method: ['Cost = kWh × price.'], inputs: [{ label: 'Price', value: 'J$50/kWh', source: 'reference' }, { label: 'Use', value: '300 kWh', source: 'entered' }] })
    const text = workingsText(w)
    expect(text).toContain('J$50/kWh')
    expect(text).toContain('300 kWh')
  })
})
