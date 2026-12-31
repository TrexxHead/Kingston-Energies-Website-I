import type { AppBill } from './appList'
import type { BillReading } from './billReading'

/** Preparing bill files in the browser: photos are shrunk (long side 1800 px, JPEG); PDFs go as they are. */

export const MAX_BASE64 = 4_300_000

export function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error('That file couldn’t be opened.'))
    r.readAsDataURL(file)
  })
}

export async function shrink(file: Blob): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error('This browser can’t open that photo format — take a JPEG photo or use the PDF.')
  }
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c
}

export function jpeg(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Couldn’t prepare the photo.'))), 'image/jpeg', 0.86))
}

/** Send one prepared file to be read. Throws with a sentence the customer can act on. */
export async function readBill(file: Blob, signal?: AbortSignal): Promise<{ reading: BillReading; app?: undefined; checks: string[] } | { app: AppBill[]; checks: string[] }> {
  const data = await toBase64(file)
  if (data.length > MAX_BASE64) throw new Error('That file is too large — under 3 MB, please.')
  const res = await fetch('/api/bills/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaType: file.type, data }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? 'The bill couldn’t be read.')
  if (Array.isArray(j.app)) return { app: j.app, checks: j.checks ?? [] }
  return { reading: j.reading, checks: j.checks ?? [] }
}
