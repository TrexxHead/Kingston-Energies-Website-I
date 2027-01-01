'use client'

import { useState } from 'react'
import { Fuel, TriangleAlert, Plus, Minus } from 'lucide-react'
import { PICTURED, picSrc, pictureFor } from '@/lib/energy/appliancePictures'
import Topbar from '../../_components/Topbar'
import { wizardCard } from '../../energy-checkup/_components/shared'
import { inputStyle, Button } from '@/components/shop/ui'
import StormPrepSubNav from '../_components/SubNav'
import CalcExplainer from '../_components/CalcExplainer'
import { sizeGenerator, CO_SAFETY_RULES, type GeneratorLoadItem } from '@/lib/energyCheckup/generatorAssistant'

interface Load { id: string; name: string; pic: string | null; motor: boolean; qty: number; watts: string; start: string }

const TILES = PICTURED.filter((p) => p.key !== 'charging')
const n = (v: string) => Number(v.replace(/,/g, '')) || 0

export default function GeneratorAssistantPage() {
  const [loads, setLoads] = useState<Load[]>([])
  const [other, setOther] = useState('')

  const patch = (id: string, p: Partial<Load>) => setLoads((all) => all.map((l) => (l.id === id ? { ...l, ...p } : l)))
  const remove = (id: string) => setLoads((all) => all.filter((l) => l.id !== id))
  const toggle = (key: string) => {
    const t = TILES.find((x) => x.key === key)!
    setLoads((all) => all.some((l) => l.id === key) ? all.filter((l) => l.id !== key) : [...all, { id: key, name: t.name, pic: t.pic, motor: t.motor, qty: 1, watts: t.watts ? String(Math.round(t.watts)) : '', start: '' }])
  }
  const addOther = () => {
    const name = other.trim()
    if (!name) return
    setLoads((all) => [...all, { id: `x-${Date.now()}`, name, pic: pictureFor(name), motor: true, qty: 1, watts: '', start: '' }])
    setOther('')
  }

  // One entry per appliance, so only one of two fridges is counted as starting.
  const parsed: GeneratorLoadItem[] = loads.filter((l) => n(l.watts) > 0).flatMap((l) =>
    Array.from({ length: l.qty }, () => ({ name: l.name, runningWatts: n(l.watts), startupWatts: n(l.start) || null })))
  const noWatts = loads.filter((l) => !n(l.watts)).map((l) => l.name)
  const noStart = loads.filter((l) => l.motor && n(l.watts) > 0 && !n(l.start)).map((l) => l.name)

  const result = sizeGenerator(parsed)

  return (
    <>
      <Topbar title="Storm prep" subtitle="Generator assistant" />
      <style>{CSS}</style>
      <div className="ke-screen" style={{ padding: 32 }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <StormPrepSubNav />

          <div style={{ ...wizardCard, marginBottom: 18, background: '#3a1414', border: '1px solid rgba(200,60,60,.35)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <TriangleAlert size={20} color="#e07a7a" style={{ flexShrink: 0 }} />
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18, margin: 0, color: '#fbe0e0' }}>
                Carbon monoxide safety — read before you run a generator
              </h2>
            </div>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {CO_SAFETY_RULES.map((rule) => (
                <li key={rule} style={{ fontSize: 13, color: 'rgba(251,224,224,.9)', lineHeight: 1.55 }}>{rule}</li>
              ))}
            </ul>
          </div>

          <div style={{ ...wizardCard, marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Fuel size={16} color="var(--ke-green-600)" />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, margin: 0 }}>What size generator do I need?</h3>
            </div>
            <p style={{ fontSize: 14.5, color: 'var(--color-text-muted)', margin: '6px 0 18px' }}>
              We don&apos;t sell generators. Tap what you&apos;d run at the same time.
            </p>

            <div className="ke-ge-tiles" role="group" aria-label="What would you run?">
              {TILES.map((t) => (
                <button key={t.key} type="button" aria-pressed={loads.some((l) => l.id === t.key)} onClick={() => toggle(t.key)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={picSrc(t.pic)} alt="" width={48} height={48} loading="lazy" />
                  {t.name}
                </button>
              ))}
            </div>
            <form className="ke-ge-other" onSubmit={(e) => { e.preventDefault(); addOther() }}>
              <input aria-label="Something else" placeholder="Something else, e.g. drill" value={other} onChange={(e) => setOther(e.target.value)} style={inputStyle} />
              <Button variant="outline" size="sm" type="submit" iconLeft={<Plus size={14} />}>Add</Button>
            </form>

            {loads.length > 0 && (
              <ul className="ke-ge-list">
                {loads.map((l) => (
                  <li key={l.id}>
                    <div className="ke-ge-top">
                      <strong>{l.name}</strong>
                      <div className="ke-ge-q">
                        <button type="button" aria-label={`One fewer ${l.name}`} onClick={() => (l.qty > 1 ? patch(l.id, { qty: l.qty - 1 }) : remove(l.id))}><Minus size={15} /></button>
                        <b>{l.qty}</b>
                        <button type="button" aria-label={`One more ${l.name}`} onClick={() => patch(l.id, { qty: Math.min(20, l.qty + 1) })}><Plus size={15} /></button>
                      </div>
                    </div>
                    <div className="ke-ge-w">
                      <label>Running watts<input inputMode="decimal" value={l.watts} placeholder="On its label" onChange={(e) => patch(l.id, { watts: e.target.value })} /></label>
                      {l.motor && <label>Starting watts<input inputMode="decimal" value={l.start} placeholder="If you know it" onChange={(e) => patch(l.id, { start: e.target.value })} /></label>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {loads.length > 0 && <p style={{ fontSize: 13.5, color: 'var(--color-text-muted)', margin: '0 0 4px' }}>The watts filled in are typical figures. Your label is better.</p>}
            {noWatts.length > 0 && <p style={{ fontSize: 14, margin: '6px 0 0', color: 'var(--color-warning-text)' }}>Not counted until you add watts: {noWatts.join(', ')}.</p>}

            {parsed.length > 0 && (
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 14, padding: 18, marginTop: 20 }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--color-text-subtle)' }}>
                  Generator size, at least
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 32, color: 'var(--color-primary-strong)', margin: '4px 0 8px' }}>
                  {Math.round(result.recommendedMinWatts).toLocaleString('en-JM')} W
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--color-text-muted)', lineHeight: 1.6 }}>
                  {Math.round(result.totalRunningWatts)}W running total
                  {result.largestStartupWatts != null && (
                    <> plus the largest single startup surge ({Math.round(result.largestStartupWatts)}W) — the moment everything else is already running and one motor kicks on.</>
                  )}
                  . Buy with headroom above this, not right up to it.
                </div>
                {noStart.length > 0 && <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.5, color: 'var(--color-warning-text)' }} data-testid="ge-nostart">{noStart.join(', ')}: a motor needs several times its running watts to start, and that isn’t in the figure above. Check the label or manual before you choose.</p>}

                <CalcExplainer>
                  <p style={{ margin: '0 0 8px' }}>
                    Running total = the sum of every appliance&apos;s running watts. Suggested size = running total −
                    the running watts of whichever appliance has the largest startup surge, + that surge figure — so
                    the moment it kicks on, everything else is already accounted for.
                  </p>
                  <p style={{ margin: 0 }}>
                    Startup surges are usually brief (a second or two) and don&apos;t typically overlap if you stagger
                    what you switch on, which is why only the single largest one is added rather than all of them
                    stacked together.
                  </p>
                </CalcExplainer>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

const CSS = `
.ke-ge-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.ke-ge-tiles button{display:grid;justify-items:center;align-content:start;gap:4px;padding:10px 4px;border-radius:14px;border:1.5px solid var(--color-border);background:var(--color-surface);color:var(--color-text);font:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer}
.ke-ge-tiles button[aria-pressed=true]{border-color:var(--ke-green-500);background:var(--color-primary-soft)}
.ke-ge-tiles img{width:48px;height:48px;object-fit:contain}
.ke-ge-other{display:flex;gap:10px;align-items:center;margin:12px 0 0}
.ke-ge-other input{flex:1;min-width:0}
.ke-ge-list{list-style:none;margin:20px 0 10px;padding:0}
.ke-ge-list li{padding:14px 0;border-top:1px solid var(--color-border);display:grid;gap:10px}
.ke-ge-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ke-ge-q{display:flex;align-items:center;gap:10px}
.ke-ge-q button{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;border:1px solid var(--color-border);background:none;color:var(--color-text);cursor:pointer}
.ke-ge-w{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ke-ge-w label{display:grid;gap:5px;font-size:13.5px;color:var(--color-text-muted)}
.ke-ge-w input{min-width:0;width:100%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--color-border);background:var(--color-bg);color:var(--color-text);font:inherit;font-size:16px}
`
