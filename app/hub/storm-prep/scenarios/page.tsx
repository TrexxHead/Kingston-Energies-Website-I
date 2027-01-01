'use client'

import { useEffect, useState } from 'react'
import { GitCompare } from 'lucide-react'
import Topbar from '../../_components/Topbar'
import { wizardCard } from '../../energy-checkup/_components/shared'
import SlideField from '@/components/calc/SlideField'
import StormPrepSubNav from '../_components/SubNav'
import CalcExplainer from '../_components/CalcExplainer'
import { computeReserve } from '../_lib/reserve'
import { useHubDevices } from '../_lib/useHubDevices'
import { LoadNotice } from '@/components/net/LoadNotice'
import { compareScenarios } from '@/lib/energyCheckup/outageSimulation'

export default function ScenariosPage() {
  const { devices, devicesLoaded, failure: devicesFailure, retry: retryDevices } = useHubDevices()
  const [reserveInput, setReserveInput] = useState('')
  const [currentW, setCurrentW] = useState('80')
  const [saverW, setSaverW] = useState('40')

  const { totalReserveWh } = computeReserve(devices)

  useEffect(() => {
    if (devicesLoaded && totalReserveWh > 0 && reserveInput === '') {
      setReserveInput(String(Math.round(totalReserveWh)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devicesLoaded, totalReserveWh])

  const reserveWh = Number(reserveInput) || 0
  const scenarios = compareScenarios(reserveWh, [
    { label: 'As you run it now', avgLoadWatts: Number(currentW) || 0 },
    { label: 'Cutting back', avgLoadWatts: Number(saverW) || 0 },
  ])
  const maxHours = Math.max(...scenarios.map((s) => s.runtimeHours ?? 0), 1)

  return (
    <>
      <Topbar title="Storm prep" subtitle="Scenario comparison" />
      <div className="ke-screen" style={{ padding: 32 }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <StormPrepSubNav />
          {devicesFailure && <div style={{ marginBottom: 14 }}><LoadNotice status={devicesFailure === 'offline' ? 'offline' : 'failed'} failure={devicesFailure} what="your registered devices" then="Backup power isn’t counted here until they load." onRetry={retryDevices} semantic testId="storm-devices-state" /></div>}

          <div style={{ ...wizardCard, marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <GitCompare size={16} color="var(--ke-green-600)" />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, margin: 0 }}>How much longer if you cut back?</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--color-text-muted)', margin: '6px 0 20px', maxWidth: 620 }}>
              The same battery, run two ways. The watts start at an example; slide them to match your home.
            </p>

            <div style={{ display: 'grid', gap: 22, marginBottom: 24 }}>
              <SlideField text="Energy in your battery" unit="Wh" value={reserveInput} onChange={setReserveInput} min={0} max={5000} step={10} hint="Printed on its label." />
              <SlideField text="What you run now" unit="W" value={currentW} onChange={setCurrentW} min={0} max={1500} step={5} />
              <SlideField text="What you’d cut down to" unit="W" value={saverW} onChange={setSaverW} min={0} max={1500} step={5} />
            </div>

            {reserveWh <= 0 && <p style={{ fontSize: 15, margin: 0 }}>Set the energy in your battery to compare.</p>}
            <div hidden={reserveWh <= 0}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {scenarios.map((s) => (
                <div key={s.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5 }}>{s.label}</span>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18, color: 'var(--color-primary-strong)' }}>
                      {s.runtimeHours === null ? '—' : `${s.runtimeHours.toFixed(1)} hours`}
                    </span>
                  </div>
                  <div style={{ height: 10, borderRadius: 999, background: 'var(--ke-gray-100)', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${s.runtimeHours ? Math.min(100, (s.runtimeHours / maxHours) * 100) : 0}%`,
                        background: s.label === 'As you run it now' ? 'var(--ke-sun-500)' : 'var(--ke-green-500)',
                        transition: 'width .4s var(--ease-out)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <CalcExplainer>
              <p style={{ margin: 0 }}>
                Runtime = reserve (Wh) ÷ average watts. This is a straight-line projection — reserve minus (load ×
                hours elapsed) — and doesn&apos;t model solar recharge during the day, load spikes, or battery
                self-discharge, so treat it as a planning estimate rather than an exact countdown.
              </p>
            </CalcExplainer>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
