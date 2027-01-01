'use client'

import dynamic from 'next/dynamic'
import CarPhoto from './CarPhoto'
import { photoMatch } from '@/lib/vehicles/carPhotos'
import { BODY_LABEL, type BodyStyle, type Powertrain } from '@/lib/vehicles/vehicle'

/**
 * Which picture the garage shows. Studio pictures are the default; the 3D
 * model (VehicleModel3D + carBuilder) is kept and can be switched back on here.
 */
export const VEHICLE_VIEW: '2d' | '3d' = '2d'

const VehicleModel3D = dynamic(() => import('./VehicleModel3D'), { ssr: false })

export interface VehicleIllustrationProps {
  bodyStyle: BodyStyle
  colour: string
  powertrain: Powertrain
  make?: string
  model?: string
  year?: number
  look?: string
  height?: number
}

export default function VehicleIllustration(props: VehicleIllustrationProps) {
  if (VEHICLE_VIEW === '3d') return <VehicleModel3D {...props} />
  const m = photoMatch(props.make, props.model, props.year, props.bodyStyle, props.look)
  // Keyed so a new model drives in instead of its picture swapping in place.
  return <CarPhoto key={m.photo.slug} photo={m.photo} colour={props.colour} height={props.height} label={m.kind === 'model' ? `Picture of a ${m.car.make} ${m.car.model}` : `Picture of a typical ${BODY_LABEL[props.bodyStyle].toLowerCase()}`} />
}
