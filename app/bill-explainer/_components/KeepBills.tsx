'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { FileText, Trash2 } from 'lucide-react'
import { Btn, card, fmt, h2, muted } from '@/app/my-energy/_components/ui'
import HoldButton from '@/components/motion/HoldButton'
import { errorText } from '@/lib/net/loadState'
import { toBase64 } from '@/lib/bills/billFile'
import { monthName } from '@/lib/bills/breakdown'
import type { BillFigures } from '@/lib/bills/savedBill'
import { periodKey, type KnownBill, type useBills } from '@/lib/bills/useBills'

/** Keeping bills is always the customer's choice: on their account, on this device, or not at all. */
export default function KeepBills({ store, fresh, files, onKept, onDrop }: { store: ReturnType<typeof useBills>; fresh: BillFigures[]; files: Map<string, Blob>; onKept: () => void; onDrop: (b: BillFigures) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [withFiles, setWithFiles] = useState(false)
  const cid = useId()
  const n = fresh.length
  const these = n === 1 ? 'this bill' : `these ${n} bills`

  async function account() {
    setBusy(true)
    setMsg(null)
    try {
      const saved = await store.keepOnAccount(fresh)
      let lost = 0
      if (withFiles && store.canKeepFiles)
        for (const b of saved) {
          const f = files.get(periodKey(b))
          if (!f) continue
          const res = await fetch(`/api/bills/${b.id}/file`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaType: f.type, data: await toBase64(f) }) }).catch(() => null)
          if (!res?.ok) lost++
        }
      setMsg(lost ? { text: `Figures saved. ${lost} file${lost === 1 ? '' : 's'} couldn’t be kept.`, bad: true } : { text: 'Saved to your account. Next time, just add your newest bill.' })
      onKept()
    } catch (e) {
      setMsg({ text: errorText(e, 'your account'), bad: true })
    }
    setBusy(false)
  }
  function device() {
    const ok = store.keepOnDevice(fresh)
    setMsg(ok ? { text: 'Kept in this browser. Anyone who uses it can see them.' } : { text: 'This browser won’t let us keep anything.', bad: true })
    if (ok) onKept()
  }
  const run = (f: () => Promise<void>) => f().catch((e) => setMsg({ text: errorText(e, 'your bills'), bad: true }))

  if (!n && !store.bills.length && !msg && !store.error) return null
  return (
    <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="keep-title" data-testid="keep-bills">
      <style>{CSS}</style>
      <h2 id="keep-title" style={h2}>{n ? `Keep ${these}?` : 'Your energy history'}</h2>
      {n > 0 && (
        <>
          <p style={{ ...muted, margin: 0 }}>Keep them and your history builds each month. The solar and vehicle tools can fill in your usual use too. If you don’t, they’re gone when you close this tab.</p>
          {store.signedIn && store.canKeepFiles && files.size > 0 && (
            <label className="ke-kb-check" htmlFor={cid}><input id={cid} type="checkbox" checked={withFiles} onChange={(e) => setWithFiles(e.target.checked)} /> Keep the photos and PDFs too, privately, so I can open them later</label>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {store.signedIn ? <Btn onClick={account} disabled={busy}>{busy ? 'Saving…' : 'Keep on my account'}</Btn> : <Link className="ke-kb-in" href="/login?callbackUrl=%2Fbill-explainer%3Fview%3Dall">Sign in to keep them</Link>}
            <Btn variant="ghost" onClick={device} disabled={busy}>Keep on this device only</Btn>
          </div>
        </>
      )}
      {msg && <p role="status" style={{ ...muted, margin: 0, color: msg.bad ? 'var(--ke-amber-text)' : 'var(--ke-accent-text)' }}>{msg.text}</p>}
      {store.error && <p role="status" style={{ ...muted, margin: 0, color: 'var(--ke-amber-text)' }}>{store.error}</p>}
      {(store.bills.length > 0 || n > 0) && (
        <details open={!n && store.bills.length <= 6}>
          <summary className="ke-kb-sum">{store.bills.length ? `${store.bills.length} kept so far` : 'Take one out'}</summary>
          <ul className="ke-kb-list">
            {fresh.map((b) => <Row key={periodKey(b)} b={b} where="Not kept" onRemove={() => onDrop(b)} />)}
            {[...store.bills].reverse().map((b) => <Row key={periodKey(b)} b={b} where={b.where === 'account' ? 'On your account' : 'On this device'} file={b.hasFile ? `/api/bills/${b.id}/file` : undefined} onRemove={() => run(() => store.remove(b as KnownBill))} />)}
          </ul>
          {store.bills.length > 1 && <HoldButton onConfirm={() => run(store.removeAll)} className="ke-kb-all">Hold to delete all of them</HoldButton>}
          {store.bills.some((b) => b.where === 'account') && <p style={{ ...muted, fontSize: 12.5, margin: '10px 0 0' }}>Deleting removes the figures, any file, and what Jordyn learned from that bill.</p>}
        </details>
      )}
    </section>
  )
}

function Row({ b, where, file, onRemove }: { b: BillFigures; where: string; file?: string; onRemove: () => void }) {
  const m = monthName(new Date((Date.parse(b.periodStart) + Date.parse(b.periodEnd)) / 2).toISOString())
  return (
    <li>
      <span><strong>{m}</strong><small>{fmt(b.kwh, 0)} kWh · J${fmt(b.currentCharges, 0)} · {b.source === 'app' ? 'JPS app · ' : ''}{where}</small></span>
      {file && <a href={file} target="_blank" rel="noopener" aria-label={`Open the bill for ${m}`}><FileText size={17} /></a>}
      <button type="button" onClick={onRemove} aria-label={`Delete the bill for ${m}`}><Trash2 size={16} /></button>
    </li>
  )
}

const CSS = `
.ke-root a.ke-kb-in,a.ke-kb-in{display:inline-flex;align-items:center;height:38px;padding:0 14px;border-radius:10px;background:var(--ke-green-500);color:#0d1714;font-weight:600;font-size:13.5px;text-decoration:none}
.ke-kb-check{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--ke-dark-text);line-height:1.45}.ke-kb-check input{margin-top:3px}
.ke-kb-sum{cursor:pointer;font-weight:600;font-size:14px;color:var(--ke-accent-text)}
.ke-kb-list{list-style:none;margin:8px 0 12px;padding:0}
.ke-kb-list li{display:flex;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid var(--ke-dark-hairline)}
.ke-kb-list li>span{flex:1;display:grid;min-width:0}
.ke-kb-list strong{font-size:14.5px;color:var(--ke-ink-strong)}.ke-kb-list small{font-size:13px;color:var(--ke-dark-text-muted)}
.ke-kb-list button,.ke-kb-list a{display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:10px;background:none;color:var(--ke-dark-text-muted);cursor:pointer}
.ke-kb-list button:hover,.ke-kb-list a:hover{background:rgb(var(--ke-fg-rgb) / .08);color:var(--ke-ink-strong)}
.ke-kb-all{height:38px;padding:0 14px;border-radius:10px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:transparent;color:var(--ke-danger-text);font-weight:600;font-size:13.5px;cursor:pointer}
`
