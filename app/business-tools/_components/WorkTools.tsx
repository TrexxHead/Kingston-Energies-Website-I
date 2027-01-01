'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { picSrc } from '@/lib/energy/appliancePictures'
import GeneratorCalc from './GeneratorCalc'
import PumpCalc from './PumpCalc'

type Tool = 'generator' | 'pump'
const TOOLS: { id: Tool; pic: string; title: string; text: string }[] = [
  { id: 'generator', pic: 'generator', title: 'Run a generator', text: 'What each hour, and each year, costs' },
  { id: 'pump', pic: 'pump', title: 'Pump water with solar', text: 'How many panels your lift needs' },
]

/** Pick the job, see only that tool. Both stay mounted so nothing typed is lost when switching. */
export default function WorkTools() {
  const [tool, setTool] = useState<Tool>('generator')
  useEffect(() => {
    if (window.location.hash === '#pump') setTool('pump')
  }, [])
  const pick = (t: Tool) => {
    setTool(t)
    window.history.replaceState(null, '', t === 'pump' ? '#pump' : window.location.pathname)
  }
  return (
    <>
      <style>{CSS}</style>
      <div className="ke-wt" role="group" aria-label="What do you want to work out?">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tool === t.id} onClick={() => pick(t.id)} data-testid={`wt-${t.id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picSrc(t.pic)} alt="" width={64} height={64} />
            <span><strong>{t.title}</strong>{t.text}</span>
          </button>
        ))}
        <Link href="/business-power-continuity">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picSrc('lights')} alt="" width={64} height={64} />
          <span><strong>Keep the business open</strong>What an outage costs, and the backup to match</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <div hidden={tool !== 'generator'}><GeneratorCalc /></div>
      <div hidden={tool !== 'pump'}><PumpCalc /></div>
    </>
  )
}

const CSS = `
.ke-wt{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:10px}
.ke-root .ke-wt>*{display:flex;align-items:center;gap:14px;min-height:88px;padding:12px 16px;border-radius:20px;border:1.5px solid rgb(var(--ke-fg-rgb) / .12);background:var(--ke-dark-card);color:var(--ke-dark-text);font:inherit;font-size:13.5px;line-height:1.4;text-align:left;text-decoration:none;cursor:pointer}
.ke-root .ke-wt>[aria-pressed=true]{border-color:var(--ke-green-400);background:color-mix(in srgb,var(--ke-green-400) 13%,var(--ke-dark-card))}
.ke-wt img{width:64px;height:64px;object-fit:contain;flex:none}
.ke-wt span{flex:1}
.ke-wt strong{display:block;font-family:var(--font-display);font-size:17px;color:var(--ke-ink-strong)}
`
