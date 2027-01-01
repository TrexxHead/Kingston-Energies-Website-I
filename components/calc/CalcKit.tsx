'use client'

/**
 * Calculator kit (audit §23.2 + §23.4). The standard calculator layout is:
 *   intro → inputs → advanced → results → what it means → how reliable → next steps → actions
 * On desktop the results column sits beside the inputs and stays in view; on phones a
 * collapsible live summary is pinned to the bottom while the visitor types.
 * Styles live in app/_design-system/calc-kit.css (loaded by the root layout).
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Calculator, ChevronUp, CircleCheck, CircleHelp, ClipboardCopy, Info, Lightbulb, ListChecks, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { RELIABILITY_LABEL, type Reliability, type SourcedInput } from '@/lib/energy/reliability'
import { readableDate, sourceLine, workingsText, type Workings } from '@/lib/energy/workings'
import { analytics } from '@/lib/analytics'

export function CalcLayout({
  intro,
  inputs,
  results,
  summary,
  detail,
  nextSteps,
  actions,
  resultsId,
}: {
  intro?: ReactNode
  /** Inputs, then any <CalcAdvanced>. */
  inputs: ReactNode
  /** Results, meaning, reliability, assumptions and warnings, in that order. */
  results: ReactNode
  /** One short line for the mobile live summary; omit when there is no result yet. */
  summary?: ReactNode
  /** Full-width result detail that does not fit the side column (wide comparison tables). */
  detail?: ReactNode
  nextSteps?: ReactNode
  actions?: ReactNode
  resultsId?: string
}) {
  const autoId = useId()
  const rid = resultsId ?? `calc-results-${autoId.replace(/:/g, '')}`
  return (
    <div className="ke-calc">
      {intro ? <p className="ke-calc-intro">{intro}</p> : null}
      <div className="ke-calc-body">
        <div className="ke-calc-main">
          {inputs}
          {summary ? <LiveSummary resultsId={rid}>{summary}</LiveSummary> : null}
        </div>
        <div className="ke-calc-side" id={rid} tabIndex={0} role="region" aria-label="Results">
          {results}
        </div>
      </div>
      {detail}
      {nextSteps}
      {actions}
    </div>
  )
}

function LiveSummary({ children, resultsId }: { children: ReactNode; resultsId: string }) {
  const [open, setOpen] = useState(false)
  const panelId = `${resultsId}-summary`
  const ref = useRef<HTMLDivElement>(null)
  // The pinned bar must never hide the field being typed in (WCAG 2.4.11): browsers treat a
  // field under a sticky bar as visible, so nudge the page until it sits clear of the bar.
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const bar = ref.current
      const el = e.target as HTMLElement | null
      if (!bar || !el || bar.contains(el) || bar.offsetParent === null || !el.closest('.ke-calc-main')) return
      const over = el.getBoundingClientRect().bottom - bar.getBoundingClientRect().top
      if (over > -8) window.scrollBy({ top: over + 16 })
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [])
  return (
    <div className="ke-calc-summary" data-testid="calc-live-summary" ref={ref}>
      <button type="button" className="ke-calc-summary__bar" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        <span>
          <small>Live result</small>
          <span aria-live="polite">{children}</span>
        </span>
        <ChevronUp size={18} aria-hidden style={{ transform: open ? 'none' : 'rotate(180deg)' }} />
      </button>
      {open && (
        <div id={panelId} className="ke-calc-summary__more">
          <span>Updates as you type. The full result, what it means and what was assumed are below your inputs.</span>
          <Link href={`#${resultsId}`}>Go to the full result</Link>
        </div>
      )}
    </div>
  )
}

function Eyebrow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="ke-calc-eyebrow">
      {icon}
      {children}
    </p>
  )
}

export function CalcInputs({ title, children, eyebrow = 'Your figures', id }: { title: string; children: ReactNode; eyebrow?: string; id?: string }) {
  const hid = useId()
  return (
    <section className="ke-calc-panel ke-calc-inputs" aria-labelledby={id ?? hid}>
      <Eyebrow icon={<SlidersHorizontal size={14} aria-hidden />}>{eyebrow}</Eyebrow>
      <h2 id={id ?? hid}>{title}</h2>
      {children}
    </section>
  )
}

export function CalcAdvanced({ summary = 'More options', children, defaultOpen }: { summary?: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="ke-calc-advanced" open={defaultOpen}>
      <summary>{summary}</summary>
      <div>{children}</div>
    </details>
  )
}

export function CalcResult({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  const hid = useId()
  return (
    <section className="ke-calc-panel ke-calc-result" aria-labelledby={hid} aria-live="polite" data-testid={testId}>
      <Eyebrow icon={<Calculator size={14} aria-hidden />}>What we worked out</Eyebrow>
      <h2 id={hid}>{title}</h2>
      {children}
    </section>
  )
}

export function CalcMeaning({ children }: { children: ReactNode }) {
  return (
    <section className="ke-calc-panel ke-calc-meaning" aria-label="What this means">
      <Eyebrow icon={<Lightbulb size={14} aria-hidden />}>What this means</Eyebrow>
      {children}
    </section>
  )
}

export function CalcAssumptions({ items, title = 'What we assumed' }: { items: ReactNode[]; title?: string }) {
  if (!items.length) return null
  return (
    <section className="ke-calc-panel ke-calc-assumptions" aria-label={title} data-testid="calc-assumptions">
      <Eyebrow icon={<Info size={14} aria-hidden />}>{title}</Eyebrow>
      <ul>
        {items.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ul>
    </section>
  )
}

export function CalcWarnings({ items }: { items: ReactNode[] }) {
  if (!items.length) return null
  return (
    <section className="ke-calc-panel ke-calc-warnings" aria-label="Check this" data-testid="calc-warnings">
      <Eyebrow icon={<TriangleAlert size={14} aria-hidden />}>Check this</Eyebrow>
      <ul>
        {items.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </section>
  )
}

const LEVEL_ICON = { solid: CircleCheck, estimate: CircleHelp, rough: TriangleAlert } as const

export function CalcReliability({ r }: { r: Reliability }) {
  const Icon = LEVEL_ICON[r.level]
  const rows: [string, string[]][] = [
    ['You entered', r.entered],
    ['Published prices', r.reference],
    ['Assumed', r.assumed],
  ]
  return (
    <section className="ke-calc-panel ke-calc-reliability" aria-label="How reliable this is" data-testid="calc-reliability" data-level={r.level}>
      <span className="ke-calc-reliability__level" data-level={r.level}>
        <Icon size={16} aria-hidden />
        How reliable: {RELIABILITY_LABEL[r.level]}
      </span>
      <p>{r.headline}</p>
      <dl>
        {rows
          .filter(([, v]) => v.length)
          .map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt>{k}</dt>
              <dd>{v.join(', ')}</dd>
            </div>
          ))}
      </dl>
    </section>
  )
}

/**
 * "How this was worked out" (audit §24.2): method, every figure used and where it came
 * from, the published sources with their dates, the calculator version and the date.
 * Collapsed by default so it never crowds the answer.
 */
export function CalcWorkings({ w, testId = 'calc-workings' }: { w: Workings; testId?: string }) {
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  // Mounted only once a result exists, so this marks the calculator as completed (audit §26.3).
  useEffect(() => {
    const page = window.location.pathname.replace(/^\/+/, '') || 'home'
    analytics.trackCalculatorComplete(testId === 'calc-workings' ? page : `${page}:${testId.replace(/-workings$/, '')}`)
  }, [testId])
  const groups: [string, SourcedInput[]][] = [
    ['You entered', w.entered],
    ['From published records', w.reference],
    ['Assumed (change these to firm it up)', w.assumed],
  ]
  const copy = () => {
    const text = workingsText(w)
    const done = (ok: boolean) => {
      setCopied(ok ? 'ok' : 'fail')
      window.setTimeout(() => setCopied(''), 2500)
    }
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false))
    else done(false)
  }
  return (
    <details className="ke-calc-panel ke-calc-workings" data-testid={testId}>
      <summary>How this was worked out</summary>
      <div className="ke-calc-workings__body">
        {w.method.length > 0 && (
          <section aria-label="Method">
            <h3>Method</h3>
            <ol>{w.method.map((m, i) => <li key={i}>{m}</li>)}</ol>
          </section>
        )}
        {groups.some(([, v]) => v.length) && (
          <section aria-label="Figures used">
            <h3>Figures used</h3>
            {groups
              .filter(([, v]) => v.length)
              .map(([k, v]) => (
                <div key={k} className="ke-calc-workings__group">
                  <p>{k}</p>
                  <ul>
                    {v.map((i) => (
                      <li key={i.label}>
                        {i.label}
                        {i.value && <>: <strong>{i.value}</strong></>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </section>
        )}
        {w.sources.length > 0 && (
          <section aria-label="Sources">
            <h3>Sources</h3>
            <ul>
              {w.sources.map((s) => (
                <li key={sourceLine(s)}>
                  {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}
                  {s.publisher && <> — {s.publisher}</>}
                  {s.date && <> — {s.dateLabel ?? 'read'} {readableDate(s.date)}</>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {w.assumptions.length > 0 && (
          <section aria-label="Assumptions">
            <h3>Assumptions</h3>
            <ul>{w.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          </section>
        )}
        <p className="ke-calc-workings__foot">
          Calculator version {w.version}, worked out <time dateTime={w.workedOutOn} suppressHydrationWarning>{readableDate(w.workedOutOn)}</time>.
          A later version or newer published prices can change the answer.
        </p>
        <button type="button" className="ke-calc-workings__copy" onClick={copy}>
          <ClipboardCopy size={14} aria-hidden /> Copy these workings
        </button>
        <span role="status" className="ke-calc-workings__status">
          {copied === 'ok' ? 'Copied.' : copied === 'fail' ? 'Couldn’t copy — select the text instead.' : ''}
        </span>
      </div>
    </details>
  )
}

export function CalcNextSteps({ children }: { children: ReactNode }) {
  return (
    <section className="ke-calc-panel ke-calc-next" aria-label="Next steps">
      <Eyebrow icon={<ListChecks size={14} aria-hidden />}>Next steps</Eyebrow>
      {children}
    </section>
  )
}

export function CalcActions({ children }: { children: ReactNode }) {
  return <div className="ke-calc-actions">{children}</div>
}
