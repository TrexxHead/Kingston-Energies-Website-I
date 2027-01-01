'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Gauge, BatteryCharging, ClipboardList, PowerOff, ListChecks, Briefcase } from 'lucide-react'
import Topbar from '../_components/Topbar'
import { wizardCard } from '../energy-checkup/_components/shared'
import StormPrepSubNav from './_components/SubNav'
import OfflineCard from './_components/OfflineCard'
import { CATEGORY_LABEL, loadChecked, loadCachedContent, syncContent, type ChecklistCategory, type StormPrepContent } from './_lib/checklist'
import { computeReserve } from './_lib/reserve'
import { useHubDevices } from './_lib/useHubDevices'
import { LoadNotice } from '@/components/net/LoadNotice'
import { classifyFailure, fetchJson, type FailureKind } from '@/lib/net/loadState'
import { buildNextActions } from './_lib/accountability'
import { inferPhase } from './_lib/phase'
import { loadProfile, isProfileComplete, type StormProfile, EMPTY_PROFILE } from './_lib/profile'

const OUTAGE_KEY = 'ke-storm-outage'

function isOutageActive(): boolean {
  try {
    const raw = localStorage.getItem(OUTAGE_KEY)
    if (!raw) return false
    return Boolean(JSON.parse(raw)?.startedAt)
  } catch {
    return false
  }
}

function hasLocalStorageContent(key: string): boolean {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return false
    const parsed = JSON.parse(raw)
    return Object.values(parsed).some((v) => typeof v === 'string' && v.trim().length > 0)
  } catch {
    return false
  }
}

interface CheckupSignal {
  id: string
  mode: 'home' | 'biz'
  estimatedKwh: number
  hasBackup: boolean | null
  completedAt: string
}

export default function StormPrepDashboard() {
  const [content, setContent] = useState<StormPrepContent>(() => loadCachedContent())
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [loaded, setLoaded] = useState(false)
  const [checkup, setCheckup] = useState<CheckupSignal | null>(null)
  const [checkupLoaded, setCheckupLoaded] = useState(false)
  const [checkupFailure, setCheckupFailure] = useState<FailureKind | null>(null)
  const { devices, devicesLoaded, failure: devicesFailure, retry: retryDevices } = useHubDevices()
  const [familyPlanSaved, setFamilyPlanSaved] = useState(false)
  const [resourcesTracked, setResourcesTracked] = useState(false)
  const [outageActive, setOutageActive] = useState(false)
  const [profile, setProfile] = useState<StormProfile>(EMPTY_PROFILE)
  const [profileLoaded, setProfileLoaded] = useState(false)

  useEffect(() => {
    setChecked(loadChecked())
    setFamilyPlanSaved(hasLocalStorageContent('ke-storm-family-plan'))
    setResourcesTracked(hasLocalStorageContent('ke-storm-my-resources'))
    setOutageActive(isOutageActive())
    setProfile(loadProfile())
    setProfileLoaded(true)
    setLoaded(true)
    syncContent().then((fresh) => {
      if (fresh) setContent(fresh)
    })
  }, [])

  useEffect(() => {
    fetchJson<{ checkup: CheckupSignal | null }>('/api/hub/energy-checkup')
      .then((d) => setCheckup(d.checkup ?? null))
      .catch((e) => {
        setCheckup(null)
        setCheckupFailure(classifyFailure(e, navigator.onLine !== false))
      })
      .finally(() => setCheckupLoaded(true))

  }, [])

  // Counted against the current admin-edited checklist, not the raw
  // checked-id set — an id checked before an admin removed that item
  // shouldn't inflate completion against a shorter or different list.
  const done = content.checklist.filter((i) => checked.has(i.id)).length
  const pct = content.checklist.length ? Math.round((done / content.checklist.length) * 100) : 0

  const categoryPct: Record<ChecklistCategory, number> = { power: 0, light: 0, food: 0, records: 0 }
  ;(Object.keys(CATEGORY_LABEL) as ChecklistCategory[]).forEach((cat) => {
    const items = content.checklist.filter((i) => i.category === cat)
    const doneInCat = items.filter((i) => checked.has(i.id)).length
    categoryPct[cat] = items.length ? Math.round((doneInCat / items.length) * 100) : 0
  })

  // Readiness score averages only the signals we actually have real data
  // for — checklist completion, whether an Energy Checkup was ever run, and
  // whether the account has a registered power bank/station. It never
  // invents a number for dimensions (food/water, medication, comms) this
  // build doesn't track yet — those show as "not tracked yet" instead.
  const signalsLoaded = loaded && checkupLoaded && devicesLoaded
  const hasBackupDevice = devices.some((d) => d.hasBattery)
  const checkupScore = checkup ? 100 : 0
  const backupScore = hasBackupDevice ? 100 : 0
  // A part that didn't load is left out of the score rather than counted as 0 (audit §24.3).
  const scoreParts = [pct, ...(checkupFailure ? [] : [checkupScore]), ...(devicesFailure ? [] : [backupScore])]
  const readinessScore = signalsLoaded ? Math.round(scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length) : null

  const { reserveDevices, totalReserveWh, unmeasuredBackupDevices } = computeReserve(devices)

  const nextActions = signalsLoaded
    ? buildNextActions({
        checkupDone: Boolean(checkup) || !!checkupFailure,
        hasBackupDevice: hasBackupDevice || !!devicesFailure,
        checklistPct: pct,
        familyPlanSaved,
        resourcesTracked,
      })
    : []

  const phase = inferPhase({ outageActive, checklistPct: pct })

  return (
    <>
      <Topbar title="Storm prep" subtitle="Get ready before an outage, not during one" />
      <div className="ke-screen" style={{ padding: 32 }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <div style={{ marginBottom: 18 }}>
            <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 30, lineHeight: 1.1, letterSpacing: '-.02em', margin: '0 0 8px' }}>
              Ready before the light goes
            </h1>
            <p style={{ fontSize: 15, color: 'var(--color-text-muted)', maxWidth: 600, lineHeight: 1.55, margin: 0 }}>
              Hurricane season runs June to November. This page helps you prepare; it is not a weather alert. For watches and warnings, follow{' '}
              <a href="https://www.odpem.org.jm/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary-strong)', textDecoration: 'underline' }}>ODPEM</a>.
            </p>
          </div>
          <Link href="/hub/storm-prep/outage" style={{ textDecoration: 'none' }}>
            <div
              style={{
                display: 'flex', alignItems: 'center', gap: 12, background: '#7a2020', borderRadius: 18, padding: '16px 22px',
                marginBottom: 18, cursor: 'pointer', transition: 'transform .15s ease',
              }}
            >
              <PowerOff size={22} color="#fff" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 16, color: '#fff' }}>The light is gone</div>
                <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,.75)' }}>See how long your battery has and what to do now</div>
              </div>
            </div>
          </Link>

          <StormPrepSubNav start={phase === 'survive' ? 'during' : 'before'} />

          {profileLoaded && !isProfileComplete(profile) && (
            <Link href="/hub/storm-prep/setup" style={{ textDecoration: 'none' }}>
              <div style={{ ...wizardCard, display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18, background: 'var(--color-primary-soft)', border: '1px solid var(--ke-green-200, #b8e0c4)' }}>
                <ClipboardList size={18} color="var(--ke-green-600)" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>Set up your storm profile</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Under a minute — tailors what gets emphasized here.</div>
                </div>
              </div>
            </Link>
          )}

          {profileLoaded && profile.propertyType === 'business' && (
            <Link href="/business-power-continuity" style={{ textDecoration: 'none' }}>
              <div style={{ ...wizardCard, display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                <Briefcase size={18} color="var(--ke-green-600)" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>Business continuity planning</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Your storm profile says this is for a business — see the dedicated continuity guide.</div>
                </div>
              </div>
            </Link>
          )}

          {signalsLoaded && nextActions.length > 0 && (
            <div style={{ ...wizardCard, marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <ListChecks size={16} color="var(--ke-green-600)" />
                <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, margin: 0 }}>Do this next</h3>
              </div>
              <div style={{ height: 12 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {nextActions.map((action, i) => (
                  <Link key={action.id} href={action.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid var(--color-border)', borderRadius: 12, padding: '12px 14px' }}>
                      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 13, color: 'var(--color-primary-strong)', flexShrink: 0 }}>{i + 1}</span>
                      <span style={{ fontSize: 13, lineHeight: 1.5 }}>{action.text}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div style={{ ...wizardCard, marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Gauge size={16} color="var(--ke-green-600)" />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, margin: 0 }}>Your storm readiness</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '6px 0 18px', maxWidth: 560 }}>
              From your checklist, your Energy Checkup and the backup power you&apos;ve registered.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 14, padding: 16 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-text-subtle)' }}>
                  Overall
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 34, margin: '6px 0 2px', color: 'var(--color-primary-strong)' }}>
                  {readinessScore === null ? '—' : `${readinessScore}%`}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                  {readinessScore === null ? 'Loading…' : checkupFailure || devicesFailure ? `Checklist${checkupFailure ? '' : ' + checkup'}${devicesFailure ? '' : ' + backup power'} — the rest didn’t load` : 'Checklist + checkup + backup power'}
                </div>
              </div>

              <Link href="/hub/storm-prep/checklist" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 14, padding: 16, height: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ClipboardList size={13} color="var(--color-text-muted)" />
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Checklist</span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, margin: '6px 0 2px' }}>{pct}%</div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{done} of {content.checklist.length} items done</div>
                </div>
              </Link>

              <div style={{ border: '1px solid var(--color-border)', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Gauge size={13} color="var(--color-text-muted)" />
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Energy checkup</span>
                </div>
                {!checkupLoaded ? (
                  <div style={{ fontSize: 13, color: 'var(--color-text-subtle)', marginTop: 10 }}>Loading…</div>
                ) : checkupFailure ? (
                  <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 10 }} role="alert" data-testid="storm-checkup-state">Couldn’t load just now.</div>
                ) : checkup ? (
                  <>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, margin: '6px 0 2px', color: 'var(--color-primary-strong)' }}>Done</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-subtle)' }}>~{Math.round(checkup.estimatedKwh)} kWh/mo estimated</div>
                  </>
                ) : (
                  <>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, margin: '6px 0 2px', color: 'var(--color-text-subtle)' }}>Not done</div>
                    <Link href="/hub/energy-checkup" style={{ fontSize: 12, color: 'var(--color-primary-strong)', textDecoration: 'none' }}>Run it →</Link>
                  </>
                )}
              </div>

              <div style={{ border: '1px solid var(--color-border)', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BatteryCharging size={13} color="var(--color-text-muted)" />
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Backup power</span>
                </div>
                {!devicesLoaded ? (
                  <div style={{ fontSize: 13, color: 'var(--color-text-subtle)', marginTop: 10 }}>Loading…</div>
                ) : devicesFailure ? (
                  <div style={{ fontSize: 13, color: 'var(--color-text-muted)', marginTop: 10 }} role="alert">Couldn’t load just now. <button type="button" onClick={retryDevices} style={{ background: 'none', border: 0, padding: 0, color: 'var(--color-primary-strong)', fontWeight: 600, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}>Try again</button></div>
                ) : hasBackupDevice ? (
                  <>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, margin: '6px 0 2px', color: 'var(--color-primary-strong)' }}>Registered</div>
                    <Link href="/hub/devices" style={{ fontSize: 12, color: 'var(--color-primary-strong)', textDecoration: 'none' }}>View devices →</Link>
                  </>
                ) : (
                  <>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, margin: '6px 0 2px', color: 'var(--color-text-subtle)' }}>None found</div>
                    <Link href="/hub/storm-prep/resources" style={{ fontSize: 12, color: 'var(--color-primary-strong)', textDecoration: 'none' }}>See the kit →</Link>
                  </>
                )}
              </div>
            </div>

            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--color-text-subtle)', marginBottom: 10 }}>
                Checklist by category
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(Object.keys(CATEGORY_LABEL) as ChecklistCategory[]).map((cat) => (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)', width: 130, flexShrink: 0 }}>{CATEGORY_LABEL[cat]}</span>
                    <div style={{ flex: 1, height: 6, borderRadius: 999, background: 'var(--ke-gray-100)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${categoryPct[cat]}%`, background: 'var(--ke-green-500)', transition: 'width .4s var(--ease-out)' }} />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--color-text-subtle)', width: 34, textAlign: 'right', flexShrink: 0 }}>{categoryPct[cat]}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {devicesLoaded && devices.length > 0 && (
            <div style={wizardCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <BatteryCharging size={16} color="var(--ke-green-600)" />
                <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, margin: 0 }}>Household energy reserve</h3>
              </div>
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '6px 0 16px', maxWidth: 560 }}>
                Usable capacity across everything you&apos;ve registered under{' '}
                <Link href="/hub/devices" style={{ color: 'var(--color-primary-strong)' }}>My devices</Link>, after real-world
                battery losses — not the raw advertised total.
              </p>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 14 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 30, color: 'var(--color-primary-strong)' }}>
                  {totalReserveWh >= 1000 ? `${(totalReserveWh / 1000).toFixed(2)} kWh` : `${Math.round(totalReserveWh)} Wh`}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                  usable, across {reserveDevices.length} registered device{reserveDevices.length === 1 ? '' : 's'}
                </span>
              </div>

              {reserveDevices.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: unmeasuredBackupDevices.length ? 14 : 0 }}>
                  {reserveDevices.map((d, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                      <span>{d.name}</span>
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>≈{Math.round(d.usableWh ?? 0)} Wh usable</span>
                    </div>
                  ))}
                </div>
              )}

              {unmeasuredBackupDevices.length > 0 && (
                <p style={{ fontSize: 11.5, color: 'var(--color-text-subtle)', margin: 0 }}>
                  {unmeasuredBackupDevices.map((d) => d.name).join(', ')} {unmeasuredBackupDevices.length === 1 ? 'has' : 'have'} a
                  battery but no listed capacity spec, so {unmeasuredBackupDevices.length === 1 ? "it's" : "they're"} not counted in
                  the total above rather than guessed at.
                </p>
              )}
            </div>
          )}

          <div style={{ marginTop: 18 }}><OfflineCard /></div>

          {content.educationalTips.length > 0 && (
            <div style={{ ...wizardCard, marginTop: 18 }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, margin: '0 0 12px' }}>Did you know?</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {content.educationalTips.map((tip, i) => (
                  <p key={i} style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.6 }}>{tip}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
