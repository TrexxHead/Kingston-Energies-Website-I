'use client'

import { errorText } from '@/lib/net/loadState'
import { useRef, useState } from 'react'
import { Camera, FileText, Loader2 } from 'lucide-react'
import { muted } from '@/app/my-energy/_components/ui'
import BillRedactor from './BillRedactor'
import type { BillReading } from '@/lib/bills/billReading'
import { jpeg, readBill, shrink } from '@/lib/bills/billFile'

/**
 * “Read my bill from a photo or PDF.” Photos are shrunk in the browser first
 * (long side 1800 px, JPEG) so they upload quickly and stay under the size
 * limit; PDFs from JPS go as they are. A photo first opens in BillRedactor so
 * personal details can be blacked out in the copy that is sent (audit §9.3d).
 * The result fills the form for the customer to check — nothing is saved by us.
 */
export interface BillPreview { url: string | null; name: string; pdf: boolean }

export default function BillPhotoReader({ onRead }: { onRead: (r: BillReading, checks: string[], preview: BillPreview) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<'idle' | 'reading' | 'error'>('idle')
  const [msg, setMsg] = useState<string | null>(null)
  const [photo, setPhoto] = useState<{ canvas: HTMLCanvasElement; name: string } | null>(null)

  async function handle(file: File) {
    setMsg(null)
    if (file.type === 'application/pdf') {
      setState('reading')
      try {
        await read(file, { url: null, name: file.name, pdf: true })
      } catch (e) {
        fail(e)
      }
      return
    }
    try {
      setPhoto({ canvas: await shrink(file), name: file.name })
      setState('idle')
    } catch (e) {
      fail(e)
    }
  }

  async function sendPhoto(covered: HTMLCanvasElement) {
    if (!photo) return
    setState('reading')
    setMsg(null)
    try {
      const blob = await jpeg(covered)
      // The covered copy is both what's sent and what's kept here to check the figures against.
      await read(blob, { url: URL.createObjectURL(blob), name: photo.name, pdf: false })
      setPhoto(null)
    } catch (e) {
      fail(e)
    }
  }

  async function read(payload: Blob, preview: BillPreview) {
    const j = await readBill(payload)
    if (j.app) throw new Error('That’s the bill list from the JPS app. Choose “Several bills” above to add every month in it, or use the bill itself here.')
    onRead(j.reading, j.checks, preview)
    setState('idle')
  }

  function fail(e: unknown) {
    setState('error')
    setMsg(errorText(e, 'the bill reader'))
  }

  return (
    <div style={{ display: 'grid', gap: 8, padding: '14px 16px', borderRadius: 16, border: '1px dashed rgba(62,207,142,.4)', background: 'rgba(62,207,142,.05)' }}>
      {photo ? (
        <BillRedactor image={photo.canvas} busy={state === 'reading'} onSend={sendPhoto} onCancel={() => (setPhoto(null), setState('idle'), setMsg(null))} />
      ) : (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={state === 'reading'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderRadius: 999, border: 0, background: 'var(--ke-green-500)', color: '#0d1714', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}
        >
          {state === 'reading' ? <Loader2 size={16} aria-hidden className="ke-spin" /> : <Camera size={16} aria-hidden />}
          {state === 'reading' ? 'Reading your bill…' : 'Read my bill from a photo or PDF'}
        </button>
        <span style={{ ...muted, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <FileText size={13} aria-hidden /> A photo of the whole first page, or the PDF from JPS.
        </span>
      </div>
      )}
      <details style={{ fontSize: 12.5 }}>
        <summary style={{ ...muted, fontSize: 12.5, cursor: 'pointer' }}>What happens to my bill?</summary>
        <p style={{ ...muted, fontSize: 12.5, margin: '6px 0 0', lineHeight: 1.55 }}>
          The file goes securely to our bill-reading service (Anthropic’s Claude) only to read the figures, then the figures come back to this page. We don’t store or log the file. The figures stay in this browser. Prefer not to share personal details? With a photo you can black out your name, address and account number on this page before it’s sent — we only need the dates, kWh and charges. A PDF is sent as it is, so use a photo if you want to cover anything.
        </p>
      </details>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        capture="environment"
        hidden
        aria-label="Bill photo or PDF"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) handle(f)
        }}
      />
      <p style={{ ...muted, fontSize: 12, margin: 0 }}>The file is sent to our AI provider (Anthropic) to read the numbers and isn’t stored by us. You check every figure before anything is worked out.</p>
      {msg && (
        <p role="alert" style={{ ...muted, color: 'var(--ke-danger-text)', margin: 0 }}>
          {msg}
        </p>
      )}
      <style>{'.ke-spin{animation:ke-spin 1s linear infinite}@keyframes ke-spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  )
}
