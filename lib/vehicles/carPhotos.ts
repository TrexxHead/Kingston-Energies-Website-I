import type { BodyStyle, Powertrain } from './vehicle'

/**
 * Studio pictures, front three-quarter view, generated with Higgsfield. Each is
 * split into the light on the car (<slug>.webp, body in white) and how much
 * paint is in each pixel (<slug>-paint.webp), so the garage can repaint it in
 * the owner's colour and keep the real reflections. Files in public/images/cars.
 *
 * This list only says what a car is called, when that shape was sold and how it
 * is powered. It holds no battery, range or energy figures: those differ by
 * version and import and come from the owner, the EPA list or the VIN.
 */
export interface CarPhoto {
  slug: string
  /** Pixel size of the trimmed render (both files share it). */
  w: number
  h: number
}

export interface PicturedCar {
  id: string
  make: string
  model: string
  /** The name it is sold under elsewhere. */
  aka?: string
  /** Years this shape was on sale (yearTo null = still on sale). */
  yearFrom: number
  yearTo: number | null
  /** Lower-case alphanumeric prefixes matched against the model name. */
  aliases: string[]
  /** Prefixes that must not match (e.g. "sealion" for the Seal). */
  exclude?: string[]
  bodyStyle: BodyStyle
  powertrain: Powertrain
  photo: CarPhoto
}

type Row = [slug: string, make: string, model: string, from: number, to: number | null, aliases: string, exclude: string, body: BodyStyle, power: Powertrain, h: number]

/** In the order they are offered: the brands seen most on Jamaican roads first. */
const ROWS: Row[] = [
  // ── BYD ──
  ['sealion7', 'BYD', 'Sealion 7', 2024, null, 'sealion7,sealion07', '', 'suv', 'bev', 659],
  ['atto3', 'BYD', 'Yuan Plus (Atto 3)', 2022, null, 'atto3,yuanplus', '', 'crossover', 'bev', 725],
  ['yuanpro', 'BYD', 'Yuan Pro (Atto 2)', 2024, null, 'yuanpro,yuanup,atto2', '', 'crossover', 'bev', 773],
  ['dolphin', 'BYD', 'Dolphin', 2021, null, 'dolphin', 'dolphinmini,dolphinsurf', 'hatchback', 'bev', 659],
  ['seagull', 'BYD', 'Seagull (Dolphin Mini)', 2023, null, 'seagull,dolphinmini,dolphinsurf', '', 'hatchback', 'bev', 701],
  ['seal', 'BYD', 'Seal', 2022, null, 'seal', 'sealion,sealu,seal05,seal06', 'sedan', 'bev', 637],
  // ── MG ──
  ['mg4', 'MG', 'MG4', 2022, null, 'mg4,4ev,4', '', 'hatchback', 'bev', 654],
  ['zsev', 'MG', 'ZS EV', 2021, null, 'zsev,zs', 'zshybrid', 'suv', 'bev', 681],
  ['mgs5', 'MG', 'MGS5 EV', 2025, null, 'mgs5,s5', '', 'suv', 'bev', 660],
  // ── BMW ──
  ['ix1', 'BMW', 'iX1', 2023, null, 'ix1', '', 'suv', 'bev', 698],
  ['ix2', 'BMW', 'iX2', 2024, null, 'ix2', '', 'crossover', 'bev', 578],
  ['ix3', 'BMW', 'iX3', 2026, null, 'ix3', '', 'suv', 'bev', 665],
  ['i4', 'BMW', 'i4', 2022, null, 'i4', '', 'sedan', 'bev', 648],
  ['i5', 'BMW', 'i5', 2024, null, 'i5', '', 'sedan', 'bev', 586],
  ['ix', 'BMW', 'iX', 2022, null, 'ix', 'ix1,ix2,ix3', 'suv', 'bev', 638],
  // ── Other electric ──
  ['leaf', 'Nissan', 'Leaf', 2018, 2025, 'leaf', '', 'hatchback', 'bev', 723],
  ['leaf1', 'Nissan', 'Leaf', 2011, 2017, 'leaf', '', 'hatchback', 'bev', 691],
  ['leaf3', 'Nissan', 'Leaf', 2026, null, 'leaf', '', 'crossover', 'bev', 699],
  ['modely', 'Tesla', 'Model Y', 2025, null, 'modely', '', 'crossover', 'bev', 646],
  ['modely1', 'Tesla', 'Model Y', 2020, 2024, 'modely', '', 'crossover', 'bev', 668],
  ['model3', 'Tesla', 'Model 3', 2024, null, 'model3', '', 'sedan', 'bev', 611],
  ['ev5', 'Kia', 'EV5', 2024, null, 'ev5', '', 'suv', 'bev', 697],
  ['ev6', 'Kia', 'EV6', 2022, null, 'ev6', '', 'crossover', 'bev', 623],
  ['niro', 'Kia', 'Niro', 2023, null, 'niro', '', 'crossover', 'bev', 663],
  ['kona', 'Hyundai', 'Kona Electric', 2024, null, 'kona', '', 'crossover', 'bev', 680],
  ['ioniq5', 'Hyundai', 'Ioniq 5', 2022, null, 'ioniq5', '', 'crossover', 'bev', 690],
  ['ioniq6', 'Hyundai', 'Ioniq 6', 2023, null, 'ioniq6', '', 'sedan', 'bev', 616],
  ['arcfoxt1', 'Arcfox', 'T1', 2025, null, 't1', '', 'hatchback', 'bev', 681],
  ['countryman', 'MINI', 'Countryman Electric', 2024, null, 'countryman', '', 'suv', 'bev', 678],
  ['ex30', 'Volvo', 'EX30', 2024, null, 'ex30', '', 'crossover', 'bev', 643],
  ['bz4x', 'Toyota', 'bZ4X', 2022, null, 'bz4x,bz', '', 'suv', 'bev', 651],
  ['ariya', 'Nissan', 'Ariya', 2022, null, 'ariya', '', 'crossover', 'bev', 637],
  ['mache', 'Ford', 'Mustang Mach-E', 2021, null, 'mustangmache,mache', '', 'crossover', 'bev', 627],
  // ── Plug-in hybrids: Jetour, BYD, then others ──
  ['t2', 'Jetour', 'T2 (Traveller)', 2023, null, 't2,traveller,traveler', '', 'suv', 'phev', 745],
  ['t1', 'Jetour', 'T1', 2025, null, 't1', '', 'suv', 'phev', 760],
  ['g700', 'Jetour', 'G700', 2025, null, 'g700', '', 'suv', 'phev', 747],
  ['f700', 'Jetour', 'F700', 2026, null, 'f700', '', 'pickup', 'phev', 689],
  ['songplus', 'BYD', 'Song Plus DM-i', 2023, null, 'songplus,sealu', '', 'suv', 'phev', 685],
  ['songpro', 'BYD', 'Song Pro DM-i', 2024, null, 'songpro', '', 'suv', 'phev', 666],
  ['shark', 'BYD', 'Shark', 2024, null, 'shark', '', 'pickup', 'phev', 699],
  ['atto8', 'BYD', 'Atto 8', 2025, null, 'atto8,tangl', '', 'suv', 'phev', 698],
  ['mghs', 'MG', 'HS plug-in', 2024, null, 'hs,ehs,hsplugin,hsphev', '', 'suv', 'phev', 739],
  ['j7', 'Jaecoo', 'J7 PHEV', 2024, null, 'j7,7', '', 'suv', 'phev', 703],
  ['outlander', 'Mitsubishi', 'Outlander PHEV', 2022, null, 'outlander', '', 'suv', 'phev', 676],
  // ── Hybrids that charge themselves ──
  ['aqua', 'Toyota', 'Aqua', 2021, null, 'aqua', '', 'hatchback', 'hev', 704],
  ['aqua1', 'Toyota', 'Aqua', 2012, 2020, 'aqua,priusc', '', 'hatchback', 'hev', 646],
  ['prius', 'Toyota', 'Prius', 2023, null, 'prius', 'priusc,priusv', 'hatchback', 'hev', 631],
  ['prius4', 'Toyota', 'Prius', 2016, 2022, 'prius', 'priusc,priusprime,priusphv,priusv', 'hatchback', 'hev', 650],
  ['prius3', 'Toyota', 'Prius', 2010, 2015, 'prius', 'priusc,priusprime,priusphv,priusv', 'hatchback', 'hev', 759],
  ['fit', 'Honda', 'Fit', 2020, null, 'fit,jazz', '', 'hatchback', 'hev', 701],
  ['fit3', 'Honda', 'Fit', 2013, 2019, 'fit,jazz', '', 'hatchback', 'hev', 735],
  ['vezel', 'Honda', 'Vezel', 2021, null, 'vezel', '', 'crossover', 'hev', 642],
  ['vezel1', 'Honda', 'Vezel', 2014, 2020, 'vezel', '', 'crossover', 'hev', 687],
  ['corollacross', 'Toyota', 'Corolla Cross', 2020, null, 'corollacross', '', 'crossover', 'hev', 693],
  ['rav4', 'Toyota', 'RAV4', 2019, 2025, 'rav4', '', 'suv', 'hev', 718],
  ['chr', 'Toyota', 'C-HR', 2017, 2023, 'chr', '', 'crossover', 'hev', 684],
]

export const PICTURED_CARS: PicturedCar[] = ROWS.map(([slug, make, model, yearFrom, yearTo, aliases, exclude, bodyStyle, powertrain, h]) => ({
  id: slug,
  make,
  model: model.replace(/ \(.*/, ''),
  ...(model.includes('(') ? { aka: model.slice(model.indexOf('(') + 1, -1) } : {}),
  yearFrom,
  yearTo,
  aliases: aliases.split(','),
  ...(exclude ? { exclude: exclude.split(',') } : {}),
  bodyStyle,
  powertrain,
  photo: { slug, w: 1400, h },
}))

/** A neutral, unbranded car for each body shape, for models that aren't pictured. */
export const BODY_PHOTOS: Record<BodyStyle, CarPhoto> = {
  hatchback: { slug: 'body-hatchback', w: 1400, h: 644 },
  sedan: { slug: 'body-sedan', w: 1400, h: 637 },
  suv: { slug: 'body-suv', w: 1400, h: 689 },
  crossover: { slug: 'body-crossover', w: 1400, h: 694 },
  pickup: { slug: 'body-pickup', w: 1400, h: 656 },
  van: { slug: 'body-van', w: 1400, h: 706 },
  coupe: { slug: 'body-coupe', w: 1400, h: 586 },
  wagon: { slug: 'body-wagon', w: 1400, h: 593 },
}

const MAKE_ALIAS: Record<string, string> = { chevy: 'chevrolet', vw: 'volkswagen', mgmotor: 'mg', omodajaecoo: 'jaecoo' }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const makeKey = (s: string) => MAKE_ALIAS[norm(s)] ?? norm(s)

/** Every pictured shape of this model, newest first. */
export function shapesOf(make: string | undefined, model: string | undefined): PicturedCar[] {
  if (!make || !model) return []
  const mk = makeKey(make)
  const full = norm(model)
  // "MG MG4": the model often repeats the make.
  const m = full.startsWith(mk) && full.length > mk.length ? full.slice(mk.length) : full
  const score = (c: PicturedCar) => Math.max(0, ...c.aliases.map((a) => ((a.length <= 2 ? m === a || m === `${a}ev` || m === `${a}phev` : m.startsWith(a) || full.startsWith(a)) ? a.length : 0)))
  const hits = PICTURED_CARS.filter((c) => makeKey(c.make) === mk && score(c) > 0 && !(c.exclude ?? []).some((e) => m.startsWith(e)))
  const best = Math.max(0, ...hits.map(score))
  return hits.filter((c) => score(c) === best).sort((a, b) => b.yearFrom - a.yearFrom)
}

export type PhotoMatch =
  /** This model, and this shape if a year was given. */
  | { kind: 'model'; car: PicturedCar; photo: CarPhoto; yearKnown: boolean }
  /** The model isn't pictured (or not that year): a typical shape instead. */
  | { kind: 'body'; photo: CarPhoto; bodyStyle: BodyStyle }

/**
 * The picture for a car. The year is optional: without one we show the shape
 * the owner picked (`look`), else the one offered first for that model. A year outside every shape
 * we have falls back to a neutral car, never to the wrong generation.
 */
export function photoMatch(make: string | undefined, model: string | undefined, year: number | undefined, bodyStyle: BodyStyle, look?: string): PhotoMatch {
  const shapes = shapesOf(make, model)
  // Half-typed years ("20", "202") don't switch the picture.
  const y = year && year >= 1990 ? year : undefined
  const car = y ? shapes.find((c) => y >= c.yearFrom && y <= (c.yearTo ?? 9999)) : (shapes.find((c) => c.id === look) ?? PICTURED_CARS.find((c) => shapes.includes(c)))
  if (car) return { kind: 'model', car, photo: car.photo, yearKnown: !!y }
  return { kind: 'body', photo: BODY_PHOTOS[bodyStyle], bodyStyle }
}

/** "2018 to 2025", "2026 on". */
export const yearsOf = (c: Pick<PicturedCar, 'yearFrom' | 'yearTo'>) => (c.yearTo ? `${c.yearFrom} to ${c.yearTo}` : `${c.yearFrom} on`)
