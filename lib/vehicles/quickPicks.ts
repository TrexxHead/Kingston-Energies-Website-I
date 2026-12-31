import { CAR_DESIGNS } from './designs'
import { CAR_PHOTOS, type CarPhoto } from './carPhotos'
import type { BodyStyle, Powertrain } from './vehicle'

/**
 * Cars that can be added with one tap: the models we have pictures of.
 * Only the name, shape and type are filled in. Battery, range and energy use
 * differ by version and import, so those still come from the EPA list, the
 * VIN or the owner.
 */
export interface QuickPick {
  id: string
  make: string
  model: string
  bodyStyle: BodyStyle
  powertrain: Powertrain
  photo: CarPhoto
}

const HYBRIDS = new Set(['toyota-aqua-2', 'toyota-prius-5', 'honda-fit-4', 'honda-vezel-2', 'toyota-corolla-cross', 'toyota-rav4-5'])

export const QUICK_PICKS: QuickPick[] = Object.entries(CAR_PHOTOS).flatMap(([id, photo]) => {
  const d = CAR_DESIGNS.find((x) => x.id === id)
  return d ? [{ id, make: d.make, model: d.model, bodyStyle: d.bodyStyle, powertrain: HYBRIDS.has(id) ? ('hev' as const) : ('bev' as const), photo }] : []
})
