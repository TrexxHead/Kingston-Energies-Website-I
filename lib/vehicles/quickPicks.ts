import { PICTURED_CARS, type PicturedCar } from './carPhotos'

/**
 * Cars that can be added with one tap: one entry per pictured model.
 * Only the name, shape and type are filled in. Battery, range and energy use
 * differ by version and import, so those still come from the EPA list, the
 * VIN or the owner.
 */
export type QuickPick = PicturedCar

/** One per model; the first shape listed stands for the others (pick yours on the next screen). */
export const QUICK_PICKS: QuickPick[] = PICTURED_CARS.filter((c, i) => PICTURED_CARS.findIndex((x) => x.make === c.make && x.model === c.model) === i)

/** Shown before a brand is chosen: a mix of what is sold new here and the common imports. */
const POPULAR = ['sealion7', 'atto3', 't2', 't1', 'mg4', 'mgs5', 'ix1', 'ix3', 'shark', 'leaf', 'aqua', 'fit', 'vezel', 'prius', 'corollacross']
export const POPULAR_PICKS = POPULAR.map((id) => QUICK_PICKS.find((p) => p.id === id)!).filter(Boolean)

/** Brands seen most on Jamaican roads first, the rest by how many models we have. */
const FIRST = ['BYD', 'Jetour', 'MG', 'BMW']
export const PICK_BRANDS: string[] = [
  ...FIRST,
  ...[...new Set(QUICK_PICKS.map((p) => p.make))]
    .filter((m) => !FIRST.includes(m))
    .sort((a, b) => QUICK_PICKS.filter((p) => p.make === b).length - QUICK_PICKS.filter((p) => p.make === a).length || a.localeCompare(b)),
]

const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Every word typed must be in the name ("toyota aqua", "yuan", "atto 3"). */
export function searchPicks(text: string): QuickPick[] {
  const words = text.trim().split(/\s+/).map(flat).filter(Boolean)
  if (!words.length) return []
  return QUICK_PICKS.filter((p) => {
    const hay = flat(`${p.make}${p.model}${p.aka ?? ''}`) + p.aliases.join(' ')
    return words.every((w) => hay.includes(w)) || hay.includes(words.join(''))
  })
}
