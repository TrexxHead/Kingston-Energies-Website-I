'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Send } from 'lucide-react'
import { Btn, card, h2, input, muted } from '@/app/my-energy/_components/ui'
import CamilleAvatar from '@/components/camille/CamilleAvatar'
import { errorText } from '@/lib/net/loadState'
import type { BillFigures } from '@/lib/bills/savedBill'

/** Jordyn talks through the bills, then takes questions. She is given the worked-out figures, never the files. */

interface Turn { role: 'user' | 'assistant'; content: string }
const ASK = ['Why did my latest bill change?', 'Which months stand out?', 'What should I do first?']

export default function JordynOnBills({ bills, context }: { bills: BillFigures[]; context: { parish: string | null; people: string | null } }) {
  const key = JSON.stringify(bills)
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const [rules, setRules] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const ctrl = useRef<AbortController | null>(null)

  // Different bills: the old conversation no longer applies.
  useEffect(() => {
    ctrl.current?.abort()
    setTurns([])
    setError(null)
    setBusy(false)
    return () => ctrl.current?.abort()
  }, [key])

  async function ask(question?: string) {
    if (busy) return
    const before = turns
    const c = new AbortController()
    ctrl.current = c
    setBusy(true)
    setError(null)
    setQ('')
    setTurns([...before, ...(question ? [{ role: 'user' as const, content: question }] : []), { role: 'assistant', content: '' }])
    try {
      const res = await fetch('/api/bills/breakdown', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bills, context, question, history: before.slice(-8) }), signal: c.signal })
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? 'Jordyn isn’t available right now.')
      setRules(res.headers.get('X-Written-By') === 'rules')
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let text = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        text += value
        setTurns((t) => [...t.slice(0, -1), { role: 'assistant', content: text }])
      }
      if (!text.trim()) throw new Error('Jordyn didn’t answer that time. Try again.')
    } catch (e) {
      if (c.signal.aborted) return
      setTurns(before)
      if (question) setQ(question)
      setError(errorText(e, 'Jordyn'))
    }
    setBusy(false)
  }

  return (
    <section style={{ ...card, display: 'grid', gap: 16 }} aria-labelledby="jb-title" data-testid="jordyn-bills">
      <style>{CSS}</style>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <CamilleAvatar size={52} />
        <div>
          <h2 id="jb-title" style={h2}>Go through it with Jordyn</h2>
          <p style={{ ...muted, margin: '2px 0 0' }}>She works from the figures above, not the bill files.</p>
        </div>
      </div>
      {!turns.length && <div><Btn onClick={() => ask()}>Explain my {bills.length === 1 ? 'bill' : 'bills'}</Btn></div>}
      {turns.length > 0 && (
        <div className="ke-jb-talk" aria-live="polite" aria-busy={busy}>
          {turns.map((t, i) => t.role === 'user' ? <p key={i} className="ke-jb-me">{t.content}</p> : (
            <div key={i} className="ke-jb-her">
              {t.content ? t.content.split(/\n{2,}/).map((p, n) => <p key={n}><Linked text={p} /></p>) : <p className="ke-jb-dots" aria-label="Jordyn is reading your bills"><i /><i /><i /></p>}
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" style={{ ...muted, margin: 0, color: 'var(--ke-danger-text)' }}>{error}</p>}
      {turns.length > 0 && !busy && !rules && (
        <>
          <div className="ke-jb-chips">{ASK.filter((a) => !turns.some((t) => t.content === a)).map((a) => <button key={a} type="button" onClick={() => ask(a)}>{a}</button>)}</div>
          <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => (e.preventDefault(), q.trim().length > 1 && ask(q.trim()))}>
            <input aria-label="Ask Jordyn about these bills" placeholder="Ask about these bills" maxLength={500} style={{ ...input, height: 44, fontSize: 16 }} value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="submit" className="ke-jb-send" aria-label="Ask" disabled={q.trim().length < 2}><Send size={17} /></button>
          </form>
        </>
      )}
    </section>
  )
}

/** Turn site paths she mentions into links. */
function Linked({ text }: { text: string }) {
  return <>{text.split(/(\/(?:my-energy|solar\/design|solar|storm-ready|shop|book|contact|bill-explainer)\b)/).map((s, i) => (i % 2 ? <Link key={i} href={s}>{s}</Link> : s))}</>
}

const CSS = `
.ke-jb-talk{display:grid;gap:14px}
.ke-jb-her{display:grid;gap:10px;font-size:15.5px;line-height:1.65;color:var(--ke-dark-text);max-width:66ch}
.ke-jb-her p{margin:0;white-space:pre-line}
.ke-root .ke-jb-her a,.ke-jb-her a{color:var(--ke-accent-text);font-weight:600}
.ke-jb-me{margin:0;justify-self:end;max-width:80%;padding:9px 14px;border-radius:16px 16px 4px 16px;background:rgb(var(--ke-fg-rgb) / .09);color:var(--ke-ink-strong);font-size:15px}
.ke-jb-chips{display:flex;flex-wrap:wrap;gap:8px}
.ke-jb-chips button{min-height:36px;padding:6px 14px;border-radius:999px;border:1px solid rgb(var(--ke-fg-rgb) / .2);background:transparent;color:var(--ke-dark-text);font-size:13.5px;cursor:pointer}
.ke-jb-chips button:hover{border-color:var(--ke-green-400)}
.ke-jb-send{flex:none;width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:12px;background:var(--ke-green-500);color:#0d1714;cursor:pointer}
.ke-jb-send:disabled{opacity:.5;cursor:default}
.ke-jb-dots{display:flex;gap:5px;padding:8px 0}.ke-jb-dots i{width:7px;height:7px;border-radius:50%;background:var(--ke-accent-text);animation:ke-jb 1.1s infinite ease-in-out}
.ke-jb-dots i:nth-child(2){animation-delay:.15s}.ke-jb-dots i:nth-child(3){animation-delay:.3s}
@keyframes ke-jb{0%,70%,100%{opacity:.25}35%{opacity:1}}
`
