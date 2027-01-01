'use client'

import { useEffect, useState } from 'react'
import { Download, WifiOff, Wifi, Check } from 'lucide-react'
import { card, muted, h2 } from '@/app/my-energy/_components/ui'
import { buildPack, PACK_KEYS, type BackupSummary, type FamilyPlanData, type SavedShelters, type SavedStorms } from '@/lib/storm/pack'
import { DIRECTORY } from '@/lib/stormPrepDirectory'
import { OFFICIAL, SAFETY } from '@/lib/storm/guidance'
import { TIMING_LABEL, TIMING_ORDER, type StormChecklistItem } from '@/lib/stormPrepDefaults'

/**
 * Offline preparedness pack (audit §18.3): a single HTML file with
 * everything this browser has saved, plus keeping this page available
 * offline. Live and saved information stay visibly separate.
 */

const OFFLINE_PAGES = ['/storm-ready', '/hub/storm-prep', '/hub/storm-prep/checklist', '/hub/storm-prep/family-plan', '/hub/storm-prep/resources']

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

export default function StormPack({ items }: { items: StormChecklistItem[] }) {
  const [online, setOnline] = useState(true)
  const [have, setHave] = useState<{ backup: boolean; family: boolean; shelters: string | null; storms: string | null; ticks: number } | null>(null)
  const [cache, setCache] = useState<'idle' | 'working' | 'done' | 'unsupported' | 'error'>('idle')

  const refresh = () => {
    const fam = read<FamilyPlanData>(PACK_KEYS.family)
    setHave({
      backup: !!read<BackupSummary>(PACK_KEYS.summary)?.devices?.length,
      family: !!fam && Object.values(fam).some((v) => typeof v === 'string' && v.trim()),
      shelters: read<SavedShelters>(PACK_KEYS.shelters)?.savedAt ?? null,
      storms: read<SavedStorms>(PACK_KEYS.storms)?.savedAt ?? null,
      ticks: (read<string[]>(PACK_KEYS.checklist) ?? []).length,
    })
  }
  useEffect(() => {
    setOnline(navigator.onLine)
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    refresh()
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  function download() {
    refresh()
    const order = (t: string) => TIMING_ORDER.indexOf(t as (typeof TIMING_ORDER)[number])
    const html = buildPack({
      generatedAt: new Date(),
      summary: read<BackupSummary>(PACK_KEYS.summary),
      checklist: {
        items: [...items].sort((a, b) => order(a.timing) - order(b.timing)).map((i) => ({ id: i.id, text: i.text, timingLabel: TIMING_LABEL[i.timing] ?? i.timing })),
        checked: read<string[]>(PACK_KEYS.checklist) ?? [],
      },
      family: read<FamilyPlanData>(PACK_KEYS.family),
      shelters: read<SavedShelters>(PACK_KEYS.shelters),
      storms: read<SavedStorms>(PACK_KEYS.storms),
      directory: DIRECTORY,
      guidance: SAFETY,
      official: OFFICIAL,
    })
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `storm-preparedness-pack-${new Date().toISOString().slice(0, 10)}.html`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  async function keepOffline() {
    if (!('serviceWorker' in navigator) || !('caches' in window)) return setCache('unsupported')
    setCache('working')
    try {
      await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      // The worker caches each page as it's fetched (network first, saved copy when offline).
      await Promise.all(OFFLINE_PAGES.map((p) => fetch(p, { credentials: 'same-origin' }).catch(() => null)))
      setCache('done')
    } catch {
      setCache('error')
    }
  }

  const when = (iso: string) => new Date(iso).toLocaleString('en-JM', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <section id="storm-pack" className="ke-sr-order-first" style={{ ...card, display: 'grid', gap: 14, scrollMarginTop: 90 }} aria-labelledby="pk-title" data-testid="storm-pack">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="pk-title" style={h2}>Your offline pack</h2>
        <span style={{ ...muted, display: 'inline-flex', gap: 6, alignItems: 'center' }} role="status" data-testid="pack-online">
          {online ? <Wifi size={15} aria-hidden /> : <WifiOff size={15} aria-hidden />} {online ? 'Online' : 'Offline — showing what this browser saved'}
        </span>
      </div>
      <p style={{ ...muted, margin: 0 }}>
        One file with your saved equipment and backup plan, the checklist, emergency contacts, your family plan, the last shelter list and storm update we retrieved (with the time), and safety guidance. It opens on any phone or computer without internet, and prints. Make it again after you change anything.
      </p>
      {have && (
        <ul className="ke-sr-packlist" data-testid="pack-contents">
          <li data-on={have.backup}>{have.backup ? <Check size={14} aria-hidden /> : '○'} Backup plan {have.backup ? '' : '— not filled in yet'}</li>
          <li data-on={have.ticks > 0}>{have.ticks > 0 ? <Check size={14} aria-hidden /> : '○'} Checklist ({have.ticks} of {items.length} ticked)</li>
          <li data-on={have.family}>{have.family ? <Check size={14} aria-hidden /> : '○'} Family plan {have.family ? '' : '— not filled in yet'}</li>
          <li data-on={!!have.shelters}>{have.shelters ? <Check size={14} aria-hidden /> : '○'} Shelters {have.shelters ? `(retrieved ${when(have.shelters)})` : '— none retrieved yet'}</li>
          <li data-on={!!have.storms}>{have.storms ? <Check size={14} aria-hidden /> : '○'} Storm update {have.storms ? `(retrieved ${when(have.storms)})` : '— none retrieved yet'}</li>
          <li data-on>
            <Check size={14} aria-hidden /> Emergency contacts and safety guidance
          </li>
        </ul>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="ke-sr-btn" onClick={download} data-testid="pack-download">
          <Download size={16} aria-hidden /> Download my pack
        </button>
        <button type="button" className="ke-sr-btn ke-sr-btn--ghost" onClick={keepOffline} disabled={cache === 'working'} data-testid="pack-offline">
          {cache === 'done' ? 'This page is saved for offline use' : cache === 'working' ? 'Saving…' : 'Keep this page available offline'}
        </button>
      </div>
      {cache === 'done' && <small style={muted}>Saved on this device. Without internet, this page opens with what you last saved; storm and shelter updates will show as saved copies with their time.</small>}
      {cache === 'unsupported' && <small style={muted}>This browser can’t keep pages offline — use “Download my pack” instead.</small>}
      {cache === 'error' && <small style={muted}>Couldn’t save the page for offline use — download the pack instead.</small>}
    </section>
  )
}
