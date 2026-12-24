'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, Trash2, Cloud, HardDrive, Pencil, Zap } from 'lucide-react'
import { PARISHES } from '@/lib/map/parishes'
import { newClientId, pruneScenario, type ProfileDevice, type ProfileProperty, type ProfileScenario } from '@/lib/energy/profileSchema'
import { useEnergyProfile, type ProfileSync } from '@/lib/energy/useEnergyProfile'
import { LABEL_PRESETS, QUICK_GROUPS, QUICK_ITEMS, quickAddDevice } from '@/lib/energy/quickAdd'
import DeviceForm, { type DevicePreset } from './DeviceForm'
import ScenarioResults from './ScenarioResults'
import EnergyOverview from './EnergyOverview'
import EnergyDashboard from './EnergyDashboard'
import GoalStart, { GoalNext, GOAL_KEY, isGoal, type MyEnergyGoal } from './GoalStart'
import { card, label, input, muted, h2, Btn, BasisChip } from './ui'
import OriginMenu from '@/components/motion/OriginMenu'
import HoldButton from '@/components/motion/HoldButton'


const MODEL_TEXT: Record<ProfileDevice['load']['kind'], string> = {
  steady: 'Steady',
  cycling: 'Cycling',
  cooling: 'Air conditioner',
  measured_energy: 'Meter reading',
}

function defaultScenario(): ProfileScenario {
  return { clientId: newClientId('scn'), name: 'Power outage', kind: 'storm', targetHours: 8, items: [] }
}

export default function MyEnergyClient() {
  const { profile, setProfile, persist, ready, sync, signedIn, notice, setNotice } = useEnergyProfile()
  const [propId, setPropId] = useState<string | null>(null)
  const [scnId, setScnId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [preset, setPreset] = useState<DevicePreset | undefined>()
  const [newProp, setNewProp] = useState({ name: 'Home', kind: 'home' as 'home' | 'business', parish: '' })

  const [goal, setGoal] = useState<MyEnergyGoal | null>(null)
  useEffect(() => {
    // A goal from a link (e.g. the homepage's "prepare for outages" → ?goal=outage) wins over a saved one.
    const fromUrl = new URLSearchParams(window.location.search).get('goal')
    let saved: string | null = null
    try { saved = localStorage.getItem(GOAL_KEY) } catch { /* storage unavailable */ }
    const g = isGoal(fromUrl) ? fromUrl : isGoal(saved) ? saved : null
    if (g) setGoal(g)
  }, [])
  const pickGoal = (g: MyEnergyGoal | null) => {
    setGoal(g)
    try { if (g) localStorage.setItem(GOAL_KEY, g); else localStorage.removeItem(GOAL_KEY) } catch { /* storage unavailable */ }
  }

  const property = profile.properties.find((p) => p.clientId === propId) ?? profile.properties[0] ?? null
  const scenario = property ? property.scenarios.find((s) => s.clientId === scnId) ?? property.scenarios[0] ?? null : null

  function updateProperty(fn: (p: ProfileProperty) => ProfileProperty) {
    if (!property) return
    persist({ ...profile, properties: profile.properties.map((p) => (p.clientId === property.clientId ? fn(p) : p)) })
  }

  function addProperty(override?: { name: string; kind: 'home' | 'business' }) {
    const base = override ?? newProp
    const p: ProfileProperty = { clientId: newClientId('prop'), name: base.name.trim() || 'Home', kind: base.kind, parish: override ? undefined : newProp.parish || undefined, devices: [], scenarios: [defaultScenario()] }
    persist({ ...profile, properties: [...profile.properties, p] })
    setPropId(p.clientId)
    setScnId(null)
  }

  async function removeProperty() {
    if (!property) return
    if (signedIn) {
      const res = await fetch(`/api/energy/properties/${encodeURIComponent(property.clientId)}`, { method: 'DELETE' })
      if (!res.ok && res.status !== 404) {
        setNotice('Could not delete that property — please try again.')
        return
      }
    }
    const next = { ...profile, properties: profile.properties.filter((p) => p.clientId !== property.clientId) }
    setPropId(null)
    if (signedIn) setProfile(next)
    else persist(next)
  }

  function addDevice(d: ProfileDevice) {
    if (property?.devices.some((x) => x.clientId === d.clientId)) {
      updateProperty((p) => ({ ...p, devices: p.devices.map((x) => (x.clientId === d.clientId ? d : x)) }))
      setEditing(null)
      return
    }
    updateProperty((p) => ({
      ...p,
      devices: [...p.devices, d],
      scenarios: p.scenarios.map((s) => (s.clientId === scenario?.clientId ? { ...s, items: [...s.items, { deviceClientId: d.clientId, simultaneous: true, essential: true }] } : s)),
    }))
    setAdding(false)
    setPreset(undefined)
  }

  function quickAdd(key: string) {
    const lp = LABEL_PRESETS.find((x) => x.key === key)
    if (lp) {
      setPreset({ name: lp.name, category: lp.category, model: lp.model, motor: lp.motor, btu: lp.btu, inverter: lp.inverter, hint: lp.hint })
      setEditing(null)
      setAdding(true)
      return
    }
    const d = quickAddDevice(key)
    if (d) addDevice(d)
  }

  /** Several typical devices in one save (the outage starter set). */
  function quickAddMany(keys: string[]) {
    const ds = keys.map(quickAddDevice).filter((d): d is ProfileDevice => !!d)
    if (!ds.length) return
    let target = property
    let props = profile.properties
    if (!target) {
      target = { clientId: newClientId('prop'), name: 'Home', kind: 'home', devices: [], scenarios: [defaultScenario()] }
      props = [...props, target]
      setPropId(target.clientId)
    }
    const scnTarget = target.scenarios.find((s) => s.kind === 'storm') ?? target.scenarios[0]
    const next: ProfileProperty = {
      ...target,
      devices: [...target.devices, ...ds],
      scenarios: target.scenarios.map((s) => (s.clientId === scnTarget?.clientId ? { ...s, items: [...s.items, ...ds.map((d) => ({ deviceClientId: d.clientId, simultaneous: true, essential: true }))] } : s)),
    }
    persist({ ...profile, properties: props.map((p) => (p.clientId === next.clientId ? next : p)) })
  }

  function onGoal(g: MyEnergyGoal) {
    pickGoal(g)
    if ((g === 'outage' || g === 'spend') && profile.properties.length === 0) addProperty({ name: 'Home', kind: 'home' })
  }

  function removeDevice(id: string) {
    updateProperty((p) => {
      const devices = p.devices.filter((d) => d.clientId !== id)
      return { ...p, devices, scenarios: p.scenarios.map((s) => pruneScenario(s, devices)) }
    })
  }

  function updateScenario(fn: (s: ProfileScenario) => ProfileScenario) {
    if (!scenario) return
    updateProperty((p) => ({ ...p, scenarios: p.scenarios.map((s) => (s.clientId === scenario.clientId ? fn(s) : s)) }))
  }

  function toggleItem(deviceId: string, key: 'included' | 'simultaneous' | 'essential', value: boolean) {
    updateScenario((s) => {
      const existing = s.items.find((i) => i.deviceClientId === deviceId)
      if (key === 'included') {
        return { ...s, items: value ? (existing ? s.items : [...s.items, { deviceClientId: deviceId, simultaneous: true, essential: true }]) : s.items.filter((i) => i.deviceClientId !== deviceId) }
      }
      return { ...s, items: s.items.map((i) => (i.deviceClientId === deviceId ? { ...i, [key]: value } : i)) }
    })
  }

  function addScenario() {
    const name = window.prompt('Name this scenario (e.g. Workday, Overnight)')
    if (!name?.trim()) return
    const s: ProfileScenario = { clientId: newClientId('scn'), name: name.trim().slice(0, 60), kind: 'custom', items: property?.devices.map((d) => ({ deviceClientId: d.clientId, simultaneous: true, essential: true })) ?? [] }
    updateProperty((p) => ({ ...p, scenarios: [...p.scenarios, s] }))
    setScnId(s.clientId)
  }

  if (!ready) return <p style={muted}>Loading your energy profile…</p>

  const SyncIcon = signedIn ? Cloud : HardDrive
  const syncText: Record<ProfileSync, string> = {
    local: 'Saved in this browser only',
    loading: 'Loading your account…',
    saving: 'Saving to your account…',
    saved: 'Saved to your account',
    error: 'Not saved to your account',
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...muted }}>
          <SyncIcon size={16} aria-hidden /> {syncText[sync]}
        </span>
        {!signedIn && (
          <span style={muted}>
            <Link href="/login?callbackUrl=/my-energy" style={{ color: 'var(--ke-accent-text)', textDecoration: 'underline' }}>Sign in</Link> to keep this profile on your account — what you’ve entered here will be merged, not duplicated.
          </span>
        )}
      </div>
      {notice && <p role="status" style={{ ...card, padding: 14, margin: 0, ...muted }}>{notice}</p>}
      <EnergyDashboard profile={profile} property={property} />

      {profile.properties.length === 0 && !goal && <GoalStart onPick={onGoal} />}
      {goal && <GoalNext goal={goal} hasDevices={!!property?.devices.length} onQuickAdd={quickAddMany} onDismiss={() => pickGoal(null)} />}
      {profile.properties.length === 0 && goal && goal !== 'outage' && goal !== 'spend' && <GoalStart onPick={onGoal} compact />}

      <EnergyOverview profile={profile} />

      {/* Properties */}
      <section id="properties" style={{ ...card, display: 'grid', gap: 14, scrollMarginTop: 84 }} aria-labelledby="props-title">
        <h2 id="props-title" style={h2}>Your properties</h2>
        {profile.properties.length > 0 && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {profile.properties.map((p) => (
              <Btn key={p.clientId} variant={p.clientId === property?.clientId ? 'primary' : 'ghost'} onClick={() => { setPropId(p.clientId); setScnId(null) }}>
                {p.name}
              </Btn>
            ))}
            {property && (
              <OriginMenu
                label={`More options for ${property.name}`}
                testId="property-more"
                actions={[{ label: 'Delete', render: (close) => (
                  <>
                    <p style={{ ...muted, fontSize: 12.5, margin: 0, padding: '8px 12px 4px', maxWidth: 230 }}>Deletes “{property.name}” with its equipment, scenarios and saved results. This can’t be undone.</p>
                    <HoldButton className="is-item" ariaLabel={`Hold to delete ${property.name}`} onConfirm={() => { close(); removeProperty() }} testId="property-delete">
                      <Trash2 size={15} aria-hidden /> Hold to delete
                    </HoldButton>
                  </>
                ) }]}
              />
            )}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label htmlFor="p-name" style={label}>Name</label>
            <input id="p-name" style={input} value={newProp.name} onChange={(e) => setNewProp({ ...newProp, name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="p-kind" style={label}>Type</label>
            <select id="p-kind" style={input} value={newProp.kind} onChange={(e) => setNewProp({ ...newProp, kind: e.target.value as 'home' | 'business' })}>
              <option value="home">Home</option>
              <option value="business">Business</option>
            </select>
          </div>
          <div>
            <label htmlFor="p-parish" style={label}>Parish (optional)</label>
            <select id="p-parish" style={input} value={newProp.parish} onChange={(e) => setNewProp({ ...newProp, parish: e.target.value })}>
              <option value="">—</option>
              {PARISHES.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <Btn variant="ghost" onClick={() => addProperty()} disabled={profile.properties.length >= 10}>
            <Plus size={14} aria-hidden /> Add property
          </Btn>
        </div>
      </section>

      {property && (
        <>
          {/* Equipment */}
          <section style={{ ...card, display: 'grid', gap: 12 }} aria-labelledby="dev-title">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h2 id="dev-title" style={h2}>Equipment at {property.name}</h2>
              {!adding && (
                <Btn onClick={() => { setEditing(null); setPreset(undefined); setAdding(true) }}>
                  <Plus size={14} aria-hidden /> Add equipment
                </Btn>
              )}
            </div>
            <p style={{ ...muted, margin: 0 }}>Enter each item once. Every tool — backup planning, storm preparation, solar readiness — reads this same list.</p>
            <div style={{ display: 'grid', gap: 8 }}>
              <span style={{ ...muted, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Zap size={14} aria-hidden /> Quick add — typical figures from our reference table, marked “Assumed” until you replace them with your label reading. Items marked “label” need a figure from the appliance first.
              </span>
              <div style={{ display: 'grid', gap: 8 }} data-testid="quick-presets">
                {QUICK_GROUPS.filter((g) => g !== 'Business' || property.kind === 'business').map((g) => (
                  <div key={g} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span style={{ ...muted, fontSize: 12, minWidth: 110 }}>{g}</span>
                    {QUICK_ITEMS.filter((q) => q.group === g).map((q) => (
                      <Btn key={q.key} variant="ghost" onClick={() => quickAdd(q.key)} ariaLabel={`Quick add ${q.name}`}>
                        <Plus size={13} aria-hidden /> {q.name}
                      </Btn>
                    ))}
                    {LABEL_PRESETS.filter((q) => q.group === g).map((q) => (
                      <Btn key={q.key} variant="ghost" onClick={() => quickAdd(q.key)} ariaLabel={`Add ${q.name} (needs its label)`}>
                        <Plus size={13} aria-hidden /> {q.name} <span style={{ fontSize: 11, opacity: 0.7 }}>· label</span>
                      </Btn>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            {property.devices.length === 0 && !adding && <p style={muted}>No equipment yet.</p>}
            {property.devices.map((d) => {
              const bases = Object.values(d.load).filter((v): v is { value: number; basis: 'measured' } => typeof v === 'object' && v !== null && 'basis' in v).map((v) => v.basis)
              return (
                <div key={d.clientId} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', padding: '10px 0', borderTop: '1px solid var(--ke-dark-hairline)' }}>
                  <span style={{ color: 'var(--ke-ink-strong)' }}>
                    {d.quantity > 1 ? `${d.quantity} × ` : ''}
                    {d.name} <span style={{ ...muted, fontSize: 12 }}>· {MODEL_TEXT[d.load.kind]}</span>
                  </span>
                  <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {[...new Set(bases)].map((b) => (
                      <BasisChip key={b} basis={b} />
                    ))}
                    <Btn variant="ghost" onClick={() => { setAdding(false); setEditing(d.clientId) }} ariaLabel={`Edit ${d.name}`}>
                      <Pencil size={14} aria-hidden />
                    </Btn>
                    <Btn variant="danger" onClick={() => removeDevice(d.clientId)} ariaLabel={`Remove ${d.name}`}>
                      <Trash2 size={14} aria-hidden />
                    </Btn>
                  </span>
                </div>
              )
            })}
          </section>
          {adding && <DeviceForm key={preset?.name ?? 'new'} preset={preset} onAdd={addDevice} onCancel={() => { setAdding(false); setPreset(undefined) }} />}
          {editing && property.devices.some((d) => d.clientId === editing) && (
            <DeviceForm key={editing} initial={property.devices.find((d) => d.clientId === editing)} onAdd={addDevice} onCancel={() => setEditing(null)} />
          )}

          {/* Scenario */}
          {scenario && (
            <section style={{ ...card, display: 'grid', gap: 14 }} aria-labelledby="scn-title">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 id="scn-title" style={h2}>Scenario</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {property.scenarios.map((s) => (
                    <Btn key={s.clientId} variant={s.clientId === scenario.clientId ? 'primary' : 'ghost'} onClick={() => setScnId(s.clientId)}>
                      {s.name}
                    </Btn>
                  ))}
                  <Btn variant="ghost" onClick={addScenario} disabled={property.scenarios.length >= 30}>
                    <Plus size={14} aria-hidden /> New scenario
                  </Btn>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
                <div>
                  <label htmlFor="s-target" style={label}>Target runtime (hours)</label>
                  <input
                    id="s-target"
                    inputMode="decimal"
                    style={input}
                    value={scenario.targetHours ?? ''}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      updateScenario((s) => ({ ...s, targetHours: e.target.value === '' || !(v > 0) ? undefined : Math.min(v, 336) }))
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="s-reserve" style={label}>Keep in reserve (%)</label>
                  <input
                    id="s-reserve"
                    inputMode="numeric"
                    style={input}
                    value={scenario.reserveFraction != null ? Math.round(scenario.reserveFraction * 100) : ''}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      updateScenario((s) => ({ ...s, reserveFraction: e.target.value === '' || !(v >= 0) ? undefined : Math.min(v, 90) / 100 }))
                    }}
                  />
                </div>
              </div>
              {property.devices.length > 0 && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', ...muted }}>
                      <th style={{ padding: '6px 4px', fontWeight: 600 }}>Equipment</th>
                      <th style={{ padding: '6px 4px', fontWeight: 600 }}>Include</th>
                      <th style={{ padding: '6px 4px', fontWeight: 600 }}>On at the same time</th>
                      <th style={{ padding: '6px 4px', fontWeight: 600 }}>Essential</th>
                    </tr>
                  </thead>
                  <tbody>
                    {property.devices.map((d) => {
                      const item = scenario.items.find((i) => i.deviceClientId === d.clientId)
                      return (
                        <tr key={d.clientId} style={{ borderTop: '1px solid var(--ke-dark-hairline)' }}>
                          <td style={{ padding: '8px 4px', color: 'var(--ke-ink-strong)' }}>{d.name}</td>
                          <td style={{ padding: '8px 4px' }}>
                            <input type="checkbox" aria-label={`Include ${d.name}`} checked={!!item} onChange={(e) => toggleItem(d.clientId, 'included', e.target.checked)} />
                          </td>
                          <td style={{ padding: '8px 4px' }}>
                            <input type="checkbox" aria-label={`${d.name} on at the same time`} disabled={!item} checked={!!item?.simultaneous} onChange={(e) => toggleItem(d.clientId, 'simultaneous', e.target.checked)} />
                          </td>
                          <td style={{ padding: '8px 4px' }}>
                            <input type="checkbox" aria-label={`${d.name} essential`} disabled={!item} checked={!!item?.essential} onChange={(e) => toggleItem(d.clientId, 'essential', e.target.checked)} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {scenario && <ScenarioResults property={property} scenario={scenario} signedIn={signedIn} />}
        </>
      )}
    </div>
  )
}
