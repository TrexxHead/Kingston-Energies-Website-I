'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, EyeOff, Loader2, PenLine, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { Btn, card, fmt, h2, input, label, muted } from '@/app/my-energy/_components/ui'
import SquashSwitch from '@/components/motion/SquashSwitch'
import { errorText } from '@/lib/net/loadState'
import { PARISHES } from '@/lib/map/parishes'
import { analyseBills } from '@/lib/energy/engine/billHistory'
import { jpeg, readBill, shrink } from '@/lib/bills/billFile'
import { linkAppBills, preferBills, type AppBill } from '@/lib/bills/appList'
import { outcomesOf } from '@/lib/bills/learning'
import { monthName } from '@/lib/bills/breakdown'
import { billFigures, MAX_BILLS, PEOPLE_BANDS, READ_FIELDS, toBillInput, type BillFigures, type ReadOutcome } from '@/lib/bills/savedBill'
import { periodKey, useBills } from '@/lib/bills/useBills'
import type { BillReading } from '@/lib/bills/billReading'
import BillRedactor from './BillRedactor'
import BillBreakdown from './BillBreakdown'
import JordynOnBills from './JordynOnBills'
import KeepBills from './KeepBills'

/**
 * Several bills at once: add them, let them be read a few at a time, check
 * every figure, then see them together. Reading only starts when asked, so
 * there's a chance to cover personal details first.
 */

const AT_ONCE = 3
const PENDING = 'ke-bill-batch-v1'

interface Draft {
  periodStart: string
  periodEnd: string
  kwh: string
  currentCharges: string
  fixedCharges: string
  readingType: BillFigures['readingType']
}
interface Item {
  id: string
  name: string
  file: Blob | null
  thumb: string | null
  covered: boolean
  status: 'waiting' | 'reading' | 'check' | 'failed'
  error?: string
  draft: Draft
  read?: BillReading
  checks: string[]
  open: boolean
  /** Read from the JPS app's list rather than a bill. */
  app?: AppBill
  autoStart?: string
}
const EMPTY: Draft = { periodStart: '', periodEnd: '', kwh: '', currentCharges: '', fixedCharges: '', readingType: 'actual' }
const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/,/g, '')))

function toFigures(i: Item): { ok: true; bill: BillFigures } | { ok: false; why: string } {
  const d = i.draft
  if (i.app && !d.periodStart) return { ok: false, why: 'We can’t see the bill before this one. Add an older screenshot, or the date it starts.' }
  if (i.app && num(d.currentCharges) == null) return { ok: false, why: 'The app cut the amount off. Add it.' }
  if (!d.periodStart || !d.periodEnd) return { ok: false, why: 'Add the dates the bill covers.' }
  if (num(d.kwh) == null) return { ok: false, why: 'Add the kWh used.' }
  if (num(d.currentCharges) == null) return { ok: false, why: 'Add the current charges.' }
  const r = i.read
  const p = billFigures.safeParse({
    periodStart: d.periodStart,
    periodEnd: d.periodEnd,
    kwh: num(d.kwh),
    readingType: d.readingType,
    currentCharges: num(d.currentCharges),
    fixedCharges: num(d.fixedCharges),
    arrears: r?.arrears.value ?? null,
    credits: r?.credits.value ?? null,
    fuelRatePerKwh: r?.fuelRatePerKwh.value ?? null,
    source: i.app ? 'app' : 'bill',
  })
  if (p.success) return { ok: true, bill: p.data }
  const m = p.error.issues[0]?.message ?? ''
  return { ok: false, why: /^(A bill|The customer)/.test(m) ? m : 'Check these figures.' }
}
const unsure = (i: Item) => (i.read ? READ_FIELDS.filter((f) => f !== 'fixedCharges' && (i.read![f].value == null || i.read![f].confidence !== 'high')) : [])

/** Months from every screenshot so far, each starting where the one before it ended. A start the customer typed is kept. */
function relink(list: Item[]): Item[] {
  const app = list.flatMap((i) => (i.app ? [i.app] : []))
  if (!app.length) return list
  const link = linkAppBills(app)
  return list.flatMap((i) => {
    const l = i.app && link.get(i.app)
    if (!l) return [i]
    if (l.repeat) return []
    const auto = i.draft.periodStart === '' || i.autoStart === i.draft.periodStart
    return [auto ? { ...i, autoStart: l.start ?? '', draft: { ...i.draft, periodStart: l.start ?? '' } } : i]
  })
}

export default function BillBatch({ active }: { active: boolean }) {
  const store = useBills()
  const [items, setItems] = useState<Item[]>([])
  const [fresh, setFresh] = useState<BillFigures[]>([])
  const [covering, setCovering] = useState<{ id: string; canvas: HTMLCanvasElement } | null>(null)
  const [drag, setDrag] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [share, setShare] = useState(true)
  const [parish, setParish] = useState('')
  const [people, setPeople] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const shareId = useId()

  // Coming back from signing in: the checked bills are still here.
  useEffect(() => {
    try {
      const p = billFigures.array().safeParse(JSON.parse(sessionStorage.getItem(PENDING) ?? '[]'))
      if (p.success && p.data.length) setFresh(p.data)
    } catch {
      /* storage unavailable */
    }
  }, [])
  useEffect(() => {
    try {
      if (fresh.length) sessionStorage.setItem(PENDING, JSON.stringify(fresh))
      else sessionStorage.removeItem(PENDING)
    } catch {
      /* storage unavailable */
    }
  }, [fresh])

  const thumbs = useRef(new Set<string>())
  useEffect(() => () => thumbs.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const thumbFor = (b: Blob) => {
    const u = URL.createObjectURL(b)
    thumbs.current.add(u)
    return u
  }

  const patch = useCallback((id: string, p: Partial<Item> | ((i: Item) => Partial<Item>)) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...(typeof p === 'function' ? p(i) : p) } : i))), [])
  const edit = (id: string, d: Partial<Draft>) => patch(id, (i) => ({ draft: { ...i.draft, ...d } }))

  async function add(files: File[]) {
    setNotice(null)
    const room = MAX_BILLS - items.length
    if (files.length > room) setNotice(`Up to ${MAX_BILLS} bills at a time, so the last ${files.length - room} weren’t added.`)
    for (const f of files.slice(0, Math.max(0, room))) {
      const pdf = f.type === 'application/pdf'
      try {
        if (pdf && f.size > 3_100_000) throw new Error('This PDF is over 3 MB. Try a photo of the first page.')
        // One at a time and kept as JPEG, so a phone never holds dozens of full photos in memory.
        const file = pdf ? f : await jpeg(await shrink(f))
        setItems((l) => [...l, { id: crypto.randomUUID(), name: f.name, file, thumb: pdf ? null : thumbFor(file), covered: false, status: 'waiting', draft: EMPTY, checks: [], open: false }])
      } catch (e) {
        setItems((l) => [...l, { id: crypto.randomUUID(), name: f.name, file: null, thumb: null, covered: false, status: 'failed', error: errorText(e, 'that file'), draft: EMPTY, checks: [], open: true }])
      }
    }
  }
  const addTyped = () => setItems((l) => (l.length >= MAX_BILLS ? l : [...l, { id: crypto.randomUUID(), name: 'Typed in', file: null, thumb: null, covered: false, status: 'check', draft: EMPTY, checks: [], open: true }]))

  async function readOne(i: Item) {
    if (!i.file) return
    patch(i.id, { status: 'reading', error: undefined })
    try {
      const got = await readBill(i.file)
      const { checks } = got
      const s = (v: number | null) => (v == null ? '' : String(v))
      if (got.app) {
        // One screenshot becomes one line per month.
        const rows: Item[] = got.app.map((b, k) => ({ ...i, id: `${i.id}-${k}`, status: 'check', app: b, checks: k ? [] : checks, open: false, draft: { ...EMPTY, periodEnd: b.billedOn, kwh: s(b.kwh), currentCharges: s(b.amount), readingType: 'unknown' } }))
        setItems((l) => relink(l.flatMap((x) => (x.id === i.id ? rows : [x]))).slice(0, MAX_BILLS))
        return
      }
      const r = got.reading
      const next: Partial<Item> = {
        status: 'check',
        read: r,
        checks,
        draft: { periodStart: r.periodStart.value ?? '', periodEnd: r.periodEnd.value ?? '', kwh: s(r.kwh.value), currentCharges: s(r.currentCharges.value), fixedCharges: s(r.fixedCharges.value), readingType: r.readingType.value ?? 'unknown' },
      }
      // Open the ones that need a look; leave clean ones as a one-line summary.
      patch(i.id, { ...next, open: checks.length > 0 || unsure({ ...i, ...next }).length > 0 })
    } catch (e) {
      patch(i.id, { status: 'failed', error: errorText(e, 'the bill reader'), open: true })
    }
  }
  const waiting = items.filter((i) => i.status === 'waiting')
  const reading = items.filter((i) => i.status === 'reading').length
  async function readAll() {
    const queue = [...waiting]
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let i = queue.shift(); i; i = queue.shift()) await readOne(i)
    }))
  }

  const checked = items.filter((i) => i.status === 'check').map((i) => ({ i, f: toFigures(i) }))
  const good = checked.flatMap((c) => (c.f.ok ? [{ i: c.i, bill: c.f.bill }] : []))
  const keys = good.map((g) => periodKey(g.bill))
  const twice = (b: BillFigures) => keys.filter((k) => k === periodKey(b)).length > 1

  function confirm() {
    const byPeriod = new Map([...fresh, ...good.map((g) => g.bill)].map((b) => [periodKey(b), b]))
    setFresh([...byPeriod.values()])
    const own = good.filter((g) => !g.i.app) // the app's list is too rough to learn from
    if (share && own.length) {
      const outcomes: ReadOutcome[] = good.flatMap((g) => (g.i.read ? outcomesOf(Object.fromEntries(READ_FIELDS.map((f) => [f, g.i.read![f]])), g.bill) : []))
      // Best effort: learning never holds up the customer's own result.
      fetch('/api/bills/learn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bills: own.map((g) => g.bill), context: { parish: parish || null, people: people || null }, outcomes }) }).catch(() => {})
    }
    setItems((l) => l.filter((i) => !good.some((g) => g.i.id === i.id)))
    setFiles((m) => new Map([...m, ...good.flatMap((g) => (g.i.file && !g.i.app ? [[periodKey(g.bill), g.i.file] as const] : []))]))
    requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }
  const [files, setFiles] = useState<Map<string, Blob>>(new Map())

  // Everything known: what was just checked, plus what's kept on this device or the account.
  const all = useMemo(() => {
    const m = new Map<string, BillFigures>(store.bills.map((b) => [periodKey(b), b]))
    for (const b of fresh) m.set(periodKey(b), b)
    return preferBills([...m.values()]).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-MAX_BILLS)
  }, [store.bills, fresh])
  const figures = useMemo(() => all.flatMap((b) => { const p = billFigures.safeParse(b); return p.success ? [p.data] : [] }), [all])
  const analysis = useMemo(() => (figures.length ? analyseBills(figures.map(toBillInput)) : null), [figures])
  const kept = store.bills.filter((b) => !fresh.some((f) => periodKey(f) === periodKey(b))).length

  return (
    <div style={{ display: 'grid', gap: 20 }} data-testid="bill-batch">
      <style>{CSS}</style>
      <section style={{ ...card, display: 'grid', gap: 16 }} aria-labelledby="batch-title">
        <div>
          <h2 id="batch-title" style={h2}>Add your JPS bills</h2>
          <p style={{ ...muted, margin: '6px 0 0' }}>Photos or PDFs, in any order, up to {MAX_BILLS} at a time. The bill itself tells you the most.</p>
          <p style={{ ...muted, margin: '4px 0 0' }}>No bills to hand? Screenshot the Billing list in the JPS app. One picture covers several months.</p>
        </div>

        {covering ? (
          <BillRedactor
            image={covering.canvas}
            busy={false}
            doneText="Use this copy"
            onCancel={() => setCovering(null)}
            onSend={async (c) => {
              const file = await jpeg(c)
              patch(covering.id, { file, thumb: thumbFor(file), covered: true })
              setCovering(null)
            }}
          />
        ) : (
          <div
            className="ke-bb-drop"
            data-over={drag || undefined}
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              add([...e.dataTransfer.files].filter((f) => /^image\/|pdf$/.test(f.type)))
            }}
          >
            <Btn onClick={() => picker.current?.click()}><Upload size={16} aria-hidden /> Choose bills</Btn>
            <Btn variant="ghost" onClick={addTyped}><PenLine size={15} aria-hidden /> Type one in</Btn>
            <span className="ke-bb-or">or drop files here</span>
            <input ref={picker} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" aria-label="Bill photos, PDFs or JPS app screenshots" data-testid="batch-files" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; add(f) }} />
          </div>
        )}
        {notice && <p role="status" style={{ ...muted, margin: 0, color: 'var(--ke-amber-text)' }}>{notice}</p>}

        {items.length > 0 && (
          <ul className="ke-bb-list">
            {items.map((i) => {
              const f = i.status === 'check' ? toFigures(i) : null
              const doubt = unsure(i)
              const title = i.app && !f?.ok ? `Bill of ${new Date(`${i.app.billedOn}T12:00:00Z`).toLocaleDateString('en-JM', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}` : i.draft.periodEnd && i.draft.periodStart && f?.ok ? monthName(new Date((Date.parse(i.draft.periodStart) + Date.parse(i.draft.periodEnd)) / 2).toISOString()) : i.name
              const dup = f?.ok && twice(f.bill)
              return (
                <li key={i.id} data-status={i.status}>
                  <div className="ke-bb-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {i.thumb ? <img src={i.thumb} alt="" /> : <span className="ke-bb-doc" aria-hidden>{i.file ? 'PDF' : <PenLine size={14} />}</span>}
                    <div className="ke-bb-name">
                      <strong>{title}</strong>
                      <span role="status">
                        {i.status === 'waiting' && (i.covered ? 'Details covered, ready to read' : 'Ready to read')}
                        {i.status === 'reading' && 'Reading…'}
                        {i.status === 'failed' && i.error}
                        {f && !f.ok && f.why}
                        {f?.ok && `${fmt(f.bill.kwh, 0)} kWh · J$${fmt(f.bill.currentCharges, 0)}`}
                        {f?.ok && i.app && ' · JPS app'}
                        {f?.ok && (dup ? ' · same dates as another file' : doubt.length || i.checks.length ? ' · have a look' : '')}
                      </span>
                    </div>
                    {i.status === 'reading' ? <Loader2 size={18} className="ke-spin" aria-hidden /> : f?.ok && !dup && !doubt.length && !i.checks.length ? <Check size={18} aria-hidden style={{ color: 'var(--ke-accent-text)' }} /> : (f || i.status === 'failed') ? <AlertTriangle size={17} aria-hidden style={{ color: 'var(--ke-amber-text)' }} /> : null}
                    {i.status === 'waiting' && i.thumb && (
                      <button type="button" className="ke-bb-icon" onClick={async () => setCovering({ id: i.id, canvas: await shrink(i.file!) })} aria-label={`Cover personal details on ${i.name}`} title="Cover personal details"><EyeOff size={17} /></button>
                    )}
                    {i.status === 'failed' && i.file && <button type="button" className="ke-bb-icon" onClick={() => readOne(i)} aria-label={`Read ${i.name} again`} title="Try again"><RotateCcw size={17} /></button>}
                    {i.status === 'check' && <button type="button" className="ke-bb-icon" aria-expanded={i.open} onClick={() => patch(i.id, { open: !i.open })} aria-label={`${i.open ? 'Hide' : 'Check'} the figures for ${title}`}><ChevronDown size={18} style={{ transform: i.open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} /></button>}
                    {i.status !== 'reading' && <button type="button" className="ke-bb-icon" onClick={() => setItems((l) => relink(l.filter((x) => x.id !== i.id)))} aria-label={`Remove ${title}`} title="Remove"><Trash2 size={16} /></button>}
                  </div>
                  {i.status === 'failed' && <button type="button" className="ke-bb-link" onClick={() => patch(i.id, { status: 'check', open: true })}>Type its figures in instead</button>}
                  {i.app && i.checks.map((c) => <p key={c} className="ke-bb-warn">{c}</p>)}
                  {i.status === 'check' && i.open && (
                    <>
                      {!i.app && i.checks.map((c) => <p key={c} className="ke-bb-warn">{c}</p>)}
                      <div className="ke-bb-fields">
                        <Field i={i} k="periodStart" text="From" type="date" onEdit={edit} />
                        <Field i={i} k="periodEnd" text="To" type="date" onEdit={edit} />
                        <Field i={i} k="kwh" text="kWh used" onEdit={edit} />
                        <Field i={i} k="currentCharges" text="Charges J$" onEdit={edit} />
                        <Field i={i} k="fixedCharges" text="Customer charge" onEdit={edit} />
                        <div>
                          <label htmlFor={`${i.id}-rt`} style={label}>Meter reading</label>
                          <select id={`${i.id}-rt`} style={input} value={i.draft.readingType} onChange={(e) => edit(i.id, { readingType: e.target.value as Draft['readingType'] })}>
                            <option value="actual">Actual (A)</option>
                            <option value="estimated">Estimated (E)</option>
                            <option value="unknown">Not sure</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {(waiting.length > 0 || reading > 0) && !covering && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <Btn onClick={readAll} disabled={reading > 0}>
              {reading ? `Reading, ${waiting.length + reading} to go` : `Read ${waiting.length === 1 ? 'this bill' : `these ${waiting.length} bills`}`}
            </Btn>
            <span style={{ ...muted, fontSize: 12.5, flex: '1 1 220px' }}>Files go to Anthropic’s Claude to be read. Tap the eye to black out your name, address or account number first.</span>
          </div>
        )}

        {good.length > 0 && !waiting.length && !reading && (
          <div className="ke-bb-go">
            <div className="ke-bb-ctx">
              <div>
                <label htmlFor="bb-parish" style={label}>Parish (optional)</label>
                <select id="bb-parish" style={input} value={parish} onChange={(e) => setParish(e.target.value)}>
                  <option value="">Not saying</option>
                  {PARISHES.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="bb-people" style={label}>People at home (optional)</label>
                <select id="bb-people" style={input} value={people} onChange={(e) => setPeople(e.target.value)}>
                  <option value="">Not saying</option>
                  {PEOPLE_BANDS.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
            </div>
            {good.some((g) => !g.i.app) && <div className="ke-bb-share">
              <SquashSwitch checked={share} onChange={setShare} labelledBy={shareId} testId="bill-share" />
              <span id={shareId}>
                <strong>Help Jordyn learn from these bills.</strong> We keep the month, daily use, price per kWh, and the parish and household size if you give them. Never your name, account number, address or the file.
              </span>
            </div>}
            <Btn onClick={confirm}>{good.length === 1 ? 'Figures are right, show me' : `Figures are right, break down ${good.length} bills`}</Btn>
          </div>
        )}
      </section>

      <div ref={result} style={{ display: 'grid', gap: 20, scrollMarginTop: 80 }}>
        {analysis && !analysis.ok && <p role="alert" style={muted}>{analysis.message}</p>}
        {analysis?.ok && (
          <>
            {analysis.value.fromApp > 0 && (
              <aside className="ke-bb-nudge" data-testid="app-nudge">
                <span><strong>{analysis.value.fromApp === analysis.value.rows.length ? 'Good start. Now add your latest bill.' : 'Swap in the bills themselves when you can.'}</strong> The app shows kWh and the total. The bill also shows your meter dates, fuel rate, customer charge and whether the reading was estimated, so Jordyn can tell you why it changed.</span>
                <Btn variant="ghost" onClick={() => picker.current?.click()}><Upload size={15} aria-hidden /> Add a bill</Btn>
              </aside>
            )}
            <BillBreakdown a={analysis.value} warnings={analysis.warnings} keptCount={kept} />
            {active && <JordynOnBills bills={figures} context={{ parish: parish || null, people: people || null }} />}
          </>
        )}
        <KeepBills store={store} fresh={fresh} files={files} onKept={() => (setFresh([]), setFiles(new Map()))} onDrop={(b) => setFresh((l) => l.filter((x) => periodKey(x) !== periodKey(b)))} />
      </div>
      {!analysis && store.ready && !items.length && (
        <p style={{ ...muted, margin: 0 }}><Plus size={13} aria-hidden style={{ verticalAlign: '-2px' }} /> Three or more bills show a pattern. Twelve show a whole year.</p>
      )}
    </div>
  )
}

function Field({ i, k, text, type, onEdit }: { i: Item; k: 'periodStart' | 'periodEnd' | 'kwh' | 'currentCharges' | 'fixedCharges'; text: string; type?: 'date'; onEdit: (id: string, d: Partial<Draft>) => void }) {
  const r = i.read?.[k]
  const same = r && (r.value == null ? i.draft[k] === '' : String(r.value) === i.draft[k])
  const doubt = r && same && k !== 'fixedCharges' && (r.value == null || r.confidence !== 'high')
  const id = `${i.id}-${k}`
  return (
    <div>
      <label htmlFor={id} style={label}>{text}</label>
      <input
        id={id}
        type={type ?? 'text'}
        inputMode={type ? undefined : 'decimal'}
        style={{ ...input, ...(doubt ? { borderColor: 'var(--ke-amber-text)' } : {}) }}
        aria-describedby={doubt ? `${id}-q` : undefined}
        value={i.draft[k]}
        onChange={(e) => onEdit(i.id, { [k]: type ? e.target.value : e.target.value.replace(/[^\d.,]/g, '') })}
      />
      {doubt && <small id={`${id}-q`} style={{ display: 'block', marginTop: 4, fontSize: 12, color: 'var(--ke-amber-text)' }}>{r.seen ? `Read as “${r.seen}”. Check it.` : 'Couldn’t read this one.'}</small>}
    </div>
  )
}

const CSS = `
.ke-spin{animation:ke-spin 1s linear infinite}@keyframes ke-spin{to{transform:rotate(360deg)}}
.ke-bb-drop{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:22px 18px;border-radius:16px;border:1.5px dashed rgb(var(--ke-fg-rgb) / .25);transition:border-color .15s,background .15s}
.ke-bb-drop[data-over]{border-color:var(--ke-green-400);background:rgba(62,207,142,.08)}
.ke-bb-or{font-size:13px;color:var(--ke-dark-text-muted)}
@media (hover:none){.ke-bb-or{display:none}}
.ke-bb-list{list-style:none;margin:0;padding:0;display:grid;gap:0;border-top:1px solid var(--ke-dark-hairline)}
.ke-bb-list>li{display:grid;gap:10px;padding:10px 0;border-bottom:1px solid var(--ke-dark-hairline)}
.ke-bb-row{display:flex;align-items:center;gap:10px;min-width:0}
.ke-bb-row img,.ke-bb-doc{flex:none;width:34px;height:44px;border-radius:6px;object-fit:cover;object-position:top;background:rgb(var(--ke-fg-rgb) / .08);box-shadow:0 0 0 1px rgb(var(--ke-fg-rgb) / .15)}
.ke-bb-doc{display:grid;place-items:center;font-size:10.5px;font-weight:700;color:var(--ke-dark-text-muted)}
.ke-bb-name{display:grid;gap:1px;flex:1;min-width:0}
.ke-bb-name strong{font-size:14.5px;color:var(--ke-ink-strong);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ke-bb-name span{font-size:13px;color:var(--ke-dark-text-muted);line-height:1.4}
.ke-bb-icon{flex:none;display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:var(--ke-dark-text-muted);cursor:pointer}
.ke-bb-icon:hover{background:rgb(var(--ke-fg-rgb) / .08);color:var(--ke-ink-strong)}
.ke-bb-link{justify-self:start;padding:4px 0;border:0;background:none;color:var(--ke-accent-text);font-weight:600;font-size:13.5px;cursor:pointer}
.ke-bb-nudge{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;padding:16px 18px;border-radius:16px;background:color-mix(in srgb,var(--ke-green-400) 10%,transparent);border:1px solid color-mix(in srgb,var(--ke-green-400) 40%,transparent);font-size:14px;line-height:1.5;color:var(--ke-dark-text)}
.ke-bb-nudge>span{flex:1 1 320px}.ke-bb-nudge strong{color:var(--ke-ink-strong)}
.ke-bb-warn{margin:0;font-size:13px;color:var(--ke-amber-text)}
.ke-bb-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.ke-bb-ctx{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:520px}
.ke-bb-ctx>div,.ke-bb-fields>div{display:flex;flex-direction:column;min-width:0}
.ke-bb-go{display:grid;gap:14px;justify-items:start}
.ke-bb-go>.ke-bb-ctx{width:100%}
.ke-bb-share{display:flex;gap:12px;align-items:flex-start;font-size:13px;line-height:1.5;color:var(--ke-dark-text-muted);max-width:620px}
.ke-bb-share strong{color:var(--ke-ink-strong)}
@media (max-width:640px){.ke-bb-fields{grid-template-columns:1fr 1fr}}
`
