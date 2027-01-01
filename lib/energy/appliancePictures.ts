import { quickAddDevice, QUICK_ITEMS } from './quickAdd'

/**
 * The tap-to-choose appliances (public/images/appliances). Watts and hours are
 * the site's reference-table starting figures and stay labelled "typical"
 * until the visitor changes them; the ones with no honest typical figure ask
 * for the label instead.
 */
export interface PicturedAppliance {
  key: string
  pic: string
  name: string
  motor: boolean
  /** Typical running watts, or null when only the label can say. */
  watts: number | null
  /** Hours a day actually drawing that (compressors cycle). */
  hours: number | null
  quantity: number
}

const PICS: [key: string, pic: string, name: string][] = [
  ['fridge', 'fridge', 'Fridge'],
  ['router', 'router', 'Wi-Fi'],
  ['lights', 'lights', 'Lights'],
  ['fan', 'fan', 'Fan'],
  ['charging', 'phone', 'Phones'],
  ['tv', 'tv', 'TV'],
  ['freezer', 'freezer', 'Freezer'],
  ['computer', 'laptop', 'Computer'],
  ['cameras', 'camera', 'Cameras'],
  ['pump', 'pump', 'Water pump'],
  ['microwave', 'microwave', 'Microwave'],
  ['ricecooker', 'ricecooker', 'Rice cooker'],
  ['kettle', 'kettle', 'Kettle'],
  ['airfryer', 'airfryer', 'Air fryer'],
  ['washer', 'washer', 'Washer'],
  ['iron', 'iron', 'Iron'],
  ['console', 'console', 'Game console'],
]

const fromTable = ([key, pic, name]: (typeof PICS)[number]): PicturedAppliance => {
  const d = quickAddDevice(key)
  const load = d?.load
  const quantity = d?.quantity ?? 1
  const motor = !!QUICK_ITEMS.find((q) => q.key === key)?.motor
  if (load?.kind === 'cycling' && load.runningWatts && load.dutyCyclePct)
    return { key, pic, name, motor, quantity, watts: load.runningWatts.value, hours: Math.round(load.dutyCyclePct.value * 2.4) / 10 }
  if (load?.kind === 'steady') return { key, pic, name, motor, quantity, watts: load.watts.value, hours: load.hoursPerDay.value }
  return { key, pic, name, motor, quantity, watts: null, hours: null }
}

export const PICTURED: PicturedAppliance[] = [
  ...PICS.map(fromTable),
  { key: 'ac', pic: 'ac', name: 'Air conditioner', motor: true, watts: null, hours: null, quantity: 1 },
  { key: 'cpap', pic: 'cpap', name: 'CPAP machine', motor: false, watts: null, hours: null, quantity: 1 },
]

export const picSrc = (pic: string) => `/images/appliances/${pic}.webp`

/** Best picture for something the visitor named themselves, or null. */
export function pictureFor(name: string): string | null {
  const n = name.toLowerCase()
  const words: [RegExp, string][] = [
    [/freezer/, 'freezer'], [/fridge|refriger|cooler/, 'fridge'], [/wi-?fi|router|modem|internet/, 'router'],
    [/light|lamp|bulb/, 'lights'], [/air ?con|\bac\b|btu/, 'ac'], [/air ?fry/, 'airfryer'], [/fan/, 'fan'],
    [/cpap|oxygen|nebuli|medical/, 'cpap'], [/phone|charging/, 'phone'], [/tablet|ipad/, 'tablet'], [/laptop|computer|\bpc\b/, 'laptop'],
    [/\btv\b|television/, 'tv'], [/camera|cctv|alarm/, 'camera'], [/pump/, 'pump'], [/micro/, 'microwave'], [/rice/, 'ricecooker'],
    [/kettle/, 'kettle'], [/wash/, 'washer'], [/iron/, 'iron'], [/console|xbox|playstation|nintendo/, 'console'], [/drill|tool/, 'tools'],
  ]
  return words.find(([re]) => re.test(n))?.[1] ?? null
}
