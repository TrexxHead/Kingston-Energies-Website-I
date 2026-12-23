import Image from 'next/image'
import { BatteryCharging, Plug, BatteryFull, Package, Cable } from 'lucide-react'
import type { Category } from '@/lib/catalog'

const ICONS: Record<Category, typeof BatteryCharging> = { powerbanks: BatteryCharging, chargers: Plug, components: Cable, stations: BatteryFull, accessories: Package }

/**
 * Product imagery: renders the real photo when available, otherwise a plain
 * plate that says a photo is coming.
 * No client state — safe in both server and client components.
 */
export default function ProductImage({
  src,
  alt,
  cat,
  sizes,
  iconSize = 40,
  priority = false,
}: {
  src: string | null
  alt: string
  cat: Category
  sizes: string
  iconSize?: number
  priority?: boolean
}) {
  if (src) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} style={{ objectFit: 'cover' }} />
  }

  const Icon = ICONS[cat]
  return (
    <div
      aria-label={alt ? `${alt}. No photo yet` : undefined}
      role={alt ? 'img' : undefined}
      aria-hidden={alt ? undefined : true}
      style={{ width: '100%', height: '100%', background: '#e4ebe3', color: '#43534a', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon size={iconSize} strokeWidth={1.3} aria-hidden />
      {iconSize >= 40 && <span style={{ fontSize: 13.5 }}>Photo coming</span>}
    </div>
  )
}
