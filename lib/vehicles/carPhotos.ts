/**
 * Studio pictures of the models most common in Jamaica (newest generation of
 * each), front three-quarter view, generated with Higgsfield from real
 * reference photos. Each is split into the light on the car
 * (<slug>.webp, body in white) and how much paint is in each pixel
 * (<slug>-paint.webp), so the garage can repaint it in the owner's colour and
 * keep the real reflections. Files in public/images/cars.
 * Models not listed keep the drawn side view (VehicleSide2D).
 */
export interface CarPhoto {
  slug: string
  /** Pixel size of the trimmed render (both files share it). */
  w: number
  h: number
}

export const CAR_PHOTOS: Record<string, CarPhoto> = {
  'toyota-aqua-2': { slug: 'aqua', w: 1400, h: 704 },
  'toyota-prius-5': { slug: 'prius', w: 1400, h: 631 },
  'honda-fit-4': { slug: 'fit', w: 1400, h: 701 },
  'honda-vezel-2': { slug: 'vezel', w: 1400, h: 642 },
  'toyota-corolla-cross': { slug: 'corollacross', w: 1400, h: 693 },
  'toyota-rav4-5': { slug: 'rav4', w: 1400, h: 718 },
  'nissan-leaf-ze1': { slug: 'leaf', w: 1400, h: 723 },
  'byd-atto3': { slug: 'atto3', w: 1400, h: 725 },
  'byd-dolphin': { slug: 'dolphin', w: 1400, h: 659 },
  'byd-seal': { slug: 'seal', w: 1400, h: 637 },
  'mg-zs-ev': { slug: 'zsev', w: 1400, h: 681 },
  'mg-4': { slug: 'mg4', w: 1400, h: 654 },
  'hyundai-ioniq5': { slug: 'ioniq5', w: 1400, h: 690 },
  'hyundai-kona-2': { slug: 'kona', w: 1400, h: 680 },
  'kia-niro-2': { slug: 'niro', w: 1400, h: 663 },
  'tesla-modely-juniper': { slug: 'modely', w: 1400, h: 646 },
}

export const photoFor = (designId: string | undefined): CarPhoto | null => (designId ? (CAR_PHOTOS[designId] ?? null) : null)
