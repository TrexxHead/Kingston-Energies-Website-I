import { groundWidthM, readPhotoFacts, type PhotoFacts } from '@/lib/solar/roofPhoto'
import type { RoofReading } from '@/lib/solar/roofReading'

export interface LoadedPhoto {
  url: string
  aspect: number
  facts: PhotoFacts
  /** Width of ground it shows, when the file says enough to work it out. */
  widthM: number
}
async function shrink(img: CanvasImageSource & { width: number; height: number }, long: number, quality: number): Promise<Blob> {
  const k = Math.min(1, long / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', quality))
}

/** Open the photo on this device: up to 4K kept, so it stays sharp when zoomed. Nothing is sent anywhere. */
export async function loadRoofPhoto(file: File): Promise<Omit<LoadedPhoto, 'widthM'> & { widthM: number | null }> {
  const facts = readPhotoFacts(await file.slice(0, 512 * 1024).arrayBuffer())
  const img = await createImageBitmap(file)
  const aspect = img.width / img.height
  const url = URL.createObjectURL(await shrink(img, 4096, 0.9))
  img.close()
  return { url, aspect, facts, widthM: groundWidthM(facts, aspect) }
}

/** Ask for the separate roofs in the photo. Only runs when the customer taps the button. */
export async function readRoofs(p: { url: string }): Promise<RoofReading> {
  const img = await createImageBitmap(await (await fetch(p.url)).blob())
  const blob = await shrink(img, 1568, 0.88)
  img.close()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 32_768) bin += String.fromCharCode(...bytes.subarray(i, i + 32_768))
  const res = await fetch('/api/solar/roof/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaType: 'image/jpeg', data: btoa(bin) }) }).catch(() => null)
  const d = await res?.json().catch(() => null)
  if (!res?.ok || !d?.reading) throw new Error(d?.error ?? 'That didn’t go through. Check your connection, or draw the roof on your photo.')
  return d.reading
}
