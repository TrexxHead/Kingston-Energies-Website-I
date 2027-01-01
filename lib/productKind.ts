/**
 * What a product actually is, read from its name and spec line. Used where a
 * mis-filed product would mislead a customer — e.g. the homepage "from"
 * prices (audit §3.4): a Lightning cable filed under Power banks must not set
 * the power-bank floor. Returns null when the wording doesn't say.
 */
export type ProductKind = 'powerbank' | 'station' | 'solar_panel' | 'charger' | 'cable' | 'adapter' | 'accessory'

const has = (s: string, re: RegExp) => re.test(s)

export function productKind(p: { name: string; spec?: string | null; cat?: string | null }): ProductKind | null {
  const s = `${p.name} ${p.spec ?? ''}`.toLowerCase()
  if (has(s, /solar\s*panel|\bpanel\b.*\b\d+\s*w\b|foldable solar/)) return 'solar_panel'
  if (has(s, /power\s*station|\bgenerator\b/)) return 'station'
  if (has(s, /power\s*bank|powerbank|\bmagsafe\b.*\bmah\b|\d[\d,]*\s*mah/) && !has(s, /\bcable\b|\bcord\b/)) return 'powerbank'
  if (has(s, /\bcable\b|\bcord\b/)) return 'cable'
  if (has(s, /wall adapter|\badapter\b|\bplug\b/)) return 'adapter'
  if (has(s, /\bcharger\b|\bcharging (brick|block)\b/)) return 'charger'
  if (has(s, /\bstand\b|\bpouch\b|\bcase\b|\borganiz|\bholder\b|\bmount\b/)) return 'accessory'
  return null
}

/** Homepage lineup groups → the kinds that may set each group's "from" price. */
export const LINEUP_KINDS: Record<string, ProductKind[]> = {
  powerbanks: ['powerbank'],
  chargers: ['charger', 'cable', 'adapter'],
  accessories: ['accessory'],
  stations: ['station'],
}

/** Category a kind belongs under, for flagging mis-filed products to staff. */
export const KIND_CATEGORY: Record<ProductKind, string[]> = {
  powerbank: ['powerbanks'],
  station: ['stations'],
  solar_panel: ['stations', 'solar'],
  charger: ['chargers', 'components'],
  cable: ['chargers', 'components'],
  adapter: ['chargers', 'components'],
  accessory: ['accessories'],
}

/** A short warning when the product's wording says it belongs elsewhere, else null. */
export function categoryMismatch(p: { name: string; spec?: string | null; cat?: string | null }): string | null {
  const k = productKind(p)
  if (!k || !p.cat) return null
  return KIND_CATEGORY[k].includes(p.cat) ? null : `Looks like a ${k.replace('_', ' ')} but is filed under “${p.cat}”.`
}

/**
 * Lowest in-stock price per lineup group. A product counts only when it is
 * in stock, priced above zero, filed under one of the group's categories AND
 * its wording says it is the right kind (unknown wording counts, so a new
 * product isn't silently dropped).
 */
export function lineupFloors<T extends { name: string; spec?: string | null; cat: string; price: number; inStock: boolean }>(
  products: T[],
  groups: Record<string, string[]>,
): Record<string, number | null> {
  const out: Record<string, number | null> = {}
  for (const [group, cats] of Object.entries(groups)) {
    const kinds = LINEUP_KINDS[group]
    const ok = products.filter((p) => {
      if (!p.inStock || !(p.price > 0) || !cats.includes(p.cat)) return false
      const k = productKind(p)
      return k == null || !kinds || kinds.includes(k)
    })
    out[group] = ok.length ? Math.min(...ok.map((p) => p.price)) : null
  }
  return out
}
