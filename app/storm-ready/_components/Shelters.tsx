'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { ExternalLink, MapPin } from 'lucide-react'
import { card, label, input, muted, h2 } from '@/app/my-energy/_components/ui'
import type { PublicRecord } from '@/lib/refdata/types'
import { PACK_KEYS, type SavedShelters } from '@/lib/storm/pack'
import { useStormMode } from './StormMode'

const ShelterMap = dynamic(() => import('./ShelterMap'), { ssr: false, loading: () => <div className="ke-sr-map" /> })

export interface ShelterPoint {
  name: string
  parish: string
  address?: string | null
  lat?: number | null
  lng?: number | null
}

/**
 * Emergency shelters from the ODPEM list as entered and approved by staff
 * (reference data). Until a list is approved we say so and send people to
 * ODPEM — we never show an unofficial or out-of-date shelter list.
 */
export default function Shelters() {
  const [records, setRecords] = useState<PublicRecord<'shelter_list'>[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [parish, setParish] = useState('')
  // When the list can't be fetched, the last copy this browser retrieved — always labelled as saved, never as live (audit §18.3).
  const [saved, setSaved] = useState<SavedShelters | null>(null)
  const stormMode = useStormMode()
  useEffect(() => {
    fetch('/api/refdata?kind=shelter_list&all=1')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        const recs: PublicRecord<'shelter_list'>[] = d.records ?? []
        setRecords(recs)
        const list = recs.flatMap((r) => r.data.shelters)
        if (list.length) {
          try {
            const copy: SavedShelters = { savedAt: new Date().toISOString(), sources: recs.map((r) => ({ title: r.source.title, retrievedAt: r.source.retrievedAt, url: r.source.url ?? null })), shelters: list.map((x) => ({ name: x.name, parish: x.parish, address: x.address ?? null })) }
            localStorage.setItem(PACK_KEYS.shelters, JSON.stringify(copy))
          } catch {
            /* storage off */
          }
        }
      })
      .catch(() => {
        setFailed(true)
        setRecords([])
        try {
          setSaved(JSON.parse(localStorage.getItem(PACK_KEYS.shelters) ?? 'null'))
        } catch {
          /* storage off */
        }
      })
  }, [])

  const live: ShelterPoint[] = useMemo(() => (records ?? []).flatMap((r) => r.data.shelters), [records])
  const shelters: ShelterPoint[] = live.length ? live : (saved?.shelters ?? [])
  const parishes = useMemo(() => [...new Set(shelters.map((s) => s.parish))].sort(), [shelters])
  const shown = parish ? shelters.filter((s) => s.parish === parish) : shelters
  const mapped = shown.filter((s) => s.lat != null && s.lng != null)
  const sources = records ?? []

  return (
    <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="sh-title">
      <h2 id="sh-title" style={h2}>Emergency shelters</h2>
      {records === null && <p style={{ ...muted, margin: 0 }}>Loading the shelter list…</p>}
      {records !== null && shelters.length === 0 && (
        <p className="ke-sr-note">
          {failed ? 'We couldn’t load the shelter list just now.' : 'We haven’t published a confirmed shelter list for this season yet.'} ODPEM announces which shelters are open before and during a storm —{' '}
          <a className="ke-sr-link" href="https://www.odpem.org.jm/" target="_blank" rel="noopener noreferrer">
            check ODPEM <ExternalLink size={13} aria-hidden />
          </a>{' '}
          or listen for announcements on local radio.
        </p>
      )}
      {!live.length && saved && saved.shelters.length > 0 && (
        <p className="ke-sr-saved" role="status" data-testid="sh-saved">
          <strong>Saved copy — not live.</strong> We couldn’t reach the shelter list, so this is the list this browser retrieved on {new Date(saved.savedAt).toLocaleString('en-JM', { dateStyle: 'medium', timeStyle: 'short' })}. Which shelters are open may have changed — confirm with ODPEM or local radio.
        </p>
      )}
      {shelters.length > 0 && (
        <>
          <p style={{ ...muted, margin: 0 }}>Not every shelter opens for every storm. Confirm which are open with ODPEM or your parish council before you travel.</p>
          {parishes.length > 1 && (
            <div style={{ maxWidth: 320 }}>
              <label htmlFor="sh-parish" style={label}>Parish</label>
              <select id="sh-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
                <option value="">All parishes ({shelters.length})</option>
                {parishes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          )}
          {mapped.length > 0 && !stormMode && <ShelterMap shelters={mapped} />}
          <ul className="ke-sr-shelters">
            {shown.slice(0, 300).map((s, i) => (
              <li key={`${s.name}-${i}`}>
                <MapPin size={16} aria-hidden />
                <div>
                  <strong>{s.name}</strong>
                  <div style={{ ...muted, fontSize: 12.5 }}>
                    {[s.address, s.parish].filter(Boolean).join(', ')}
                  </div>
                </div>
                {s.lat != null && s.lng != null && (
                  <a className="ke-sr-link" href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} target="_blank" rel="noopener noreferrer">
                    Directions <ExternalLink size={13} aria-hidden />
                  </a>
                )}
              </li>
            ))}
          </ul>
          {shown.length > 300 && <p style={{ ...muted, margin: 0 }}>Showing 300 of {shown.length} — choose a parish to narrow the list.</p>}
          <p style={{ ...muted, fontSize: 12, margin: 0 }}>
            {live.length ? sources.map((r) => `${r.source.title}, read ${r.source.retrievedAt}`).join(' · ') : saved?.sources.map((r) => `${r.title}, read ${r.retrievedAt}`).join(' · ')}
          </p>
        </>
      )}
    </section>
  )
}
