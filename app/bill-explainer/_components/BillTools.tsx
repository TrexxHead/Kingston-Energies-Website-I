'use client'

import { useEffect, useState } from 'react'
import { FileText, Files } from 'lucide-react'
import BillExplainer from './BillExplainer'
import BillBatch from './BillBatch'

/** One bill in detail, or every bill together. The choice is in the address, so it can be linked to. */
export default function BillTools() {
  const [view, setView] = useState<'one' | 'all'>('one')
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') === 'all') setView('all')
  }, [])
  const pick = (v: 'one' | 'all') => {
    setView(v)
    window.history.replaceState(window.history.state, '', v === 'all' ? '/bill-explainer?view=all' : '/bill-explainer')
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{CSS}</style>
      <div className="ke-bt-pick" role="group" aria-label="What would you like explained?">
        <button type="button" aria-pressed={view === 'one'} onClick={() => pick('one')} data-testid="bills-one">
          <FileText size={20} aria-hidden />
          <span><strong>One bill</strong><small>This month, line by line</small></span>
        </button>
        <button type="button" aria-pressed={view === 'all'} onClick={() => pick('all')} data-testid="bills-all">
          <Files size={20} aria-hidden />
          <span><strong>Several bills</strong><small>Photos, PDFs or JPS app screenshots</small></span>
        </button>
      </div>
      {/* Both stay mounted once opened, so switching never loses what was typed. */}
      <div hidden={view !== 'one'}><BillExplainer /></div>
      <div hidden={view !== 'all'}><BillBatch active={view === 'all'} /></div>
    </div>
  )
}

const CSS = `
.ke-bt-pick{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ke-bt-pick button{display:flex;align-items:center;gap:12px;text-align:left;padding:14px 16px;border-radius:16px;border:1px solid rgb(var(--ke-fg-rgb) / .16);background:var(--ke-dark-card);color:var(--ke-dark-text);cursor:pointer;font:inherit}
.ke-bt-pick button[aria-pressed="true"]{border-color:var(--ke-green-400);box-shadow:inset 0 0 0 1px var(--ke-green-400)}
.ke-bt-pick svg{flex:none;color:var(--ke-accent-text)}
.ke-bt-pick span{display:grid;gap:2px;min-width:0}
.ke-bt-pick strong{font-size:15.5px;color:var(--ke-ink-strong)}
.ke-bt-pick small{font-size:12.5px;line-height:1.35;color:var(--ke-dark-text-muted)}
@media (max-width:420px){.ke-bt-pick button{flex-direction:column;align-items:flex-start;gap:8px;padding:12px}}
`
