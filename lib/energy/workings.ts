/**
 * "How this was worked out" (audit §24.2): one plain record of how a result was
 * reached, shown under every calculator result.
 *
 *  - method:  the steps, in words, in the order the engine does them
 *  - inputs:  every figure that went in, grouped by where it came from
 *             (you entered it / an approved published record / assumed)
 *  - sources: the published records used, with the publisher and the date they
 *             were read or approved
 *  - version: the calculation engine version, and the date it was worked out
 *
 * Pure and client-safe, so it can be unit tested and reused in saved reports.
 */
import { CALC_ENGINE_VERSION } from './engine/version'
import { reliability, type Reliability, type SourcedInput } from './reliability'

export interface WorkingsSource {
  /** What the record is, e.g. "Average pump prices". */
  name: string
  /** Who published it, e.g. "Petrojam price notice". */
  publisher?: string
  /** ISO date the record was read, approved or took effect. */
  date?: string
  /** How to read the date: defaults to "read". */
  dateLabel?: 'read' | 'approved' | 'in force from' | 'published'
  url?: string
}

export interface WorkingsSpec {
  method: string[]
  inputs: SourcedInput[]
  sources?: (WorkingsSource | null | undefined | false)[]
  assumptions?: (string | null | undefined | false)[]
  version?: string
  /** When the result was worked out; defaults to now. */
  on?: Date
}

export interface Workings {
  method: string[]
  entered: SourcedInput[]
  reference: SourcedInput[]
  assumed: SourcedInput[]
  sources: WorkingsSource[]
  assumptions: string[]
  version: string
  /** YYYY-MM-DD in Jamaica time. */
  workedOutOn: string
}

const JA = 'America/Jamaica'

/** YYYY-MM-DD for a moment, in Jamaica time (so server and browser agree on the day). */
export function jamaicaDate(d: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: JA, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** "19 Dec 2026" for an ISO date or timestamp; unknown or malformed stays as given. */
export function readableDate(iso: string | undefined): string | undefined {
  if (!iso) return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return iso
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const mi = Number(m[2]) - 1
  if (mi < 0 || mi > 11) return iso
  return `${Number(m[3])} ${months[mi]} ${m[1]}`
}

export function buildWorkings(spec: WorkingsSpec): Workings {
  // One row per label: a later entry for the same figure replaces an earlier one.
  const byLabel = new Map<string, SourcedInput>()
  for (const i of spec.inputs) byLabel.set(i.label, i)
  const inputs = [...byLabel.values()]
  const pick = (s: SourcedInput['source']) => inputs.filter((i) => i.source === s)

  const seen = new Set<string>()
  const sources: WorkingsSource[] = []
  for (const s of spec.sources ?? []) {
    if (!s || !s.name.trim()) continue
    const key = `${s.name}|${s.publisher ?? ''}|${s.date ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    sources.push(s)
  }

  const assumptions = [...new Set((spec.assumptions ?? []).filter((a): a is string => typeof a === 'string' && a.trim() !== ''))]

  return {
    method: spec.method.filter((m) => m.trim() !== ''),
    entered: pick('entered'),
    reference: pick('reference'),
    assumed: pick('assumed'),
    sources,
    assumptions,
    version: spec.version ?? CALC_ENGINE_VERSION,
    workedOutOn: jamaicaDate(spec.on ?? new Date()),
  }
}

const SOURCE_WORD: Record<SourcedInput['source'], string> = {
  entered: 'you entered',
  reference: 'published record',
  assumed: 'assumed',
}

export function sourceLine(s: WorkingsSource): string {
  const when = readableDate(s.date)
  return [s.name, s.publisher, when ? `${s.dateLabel ?? 'read'} ${when}` : null].filter(Boolean).join(' — ')
}

/** Plain text of the workings, for copying into a message or a saved report. */
export function workingsText(w: Workings): string {
  const out: string[] = ['How this was worked out', '']
  if (w.method.length) {
    out.push('Method:')
    w.method.forEach((m, i) => out.push(`${i + 1}. ${m}`))
    out.push('')
  }
  const rows = [...w.entered, ...w.reference, ...w.assumed]
  if (rows.length) {
    out.push('Figures used:')
    for (const r of rows) out.push(`- ${r.label}${r.value ? `: ${r.value}` : ''} (${SOURCE_WORD[r.source]})`)
    out.push('')
  }
  if (w.sources.length) {
    out.push('Sources:')
    for (const s of w.sources) out.push(`- ${sourceLine(s)}${s.url ? ` (${s.url})` : ''}`)
    out.push('')
  }
  if (w.assumptions.length) {
    out.push('Assumptions:')
    for (const a of w.assumptions) out.push(`- ${a}`)
    out.push('')
  }
  out.push(`Calculator version ${w.version}, worked out ${readableDate(w.workedOutOn)}.`)
  return out.join('\n')
}

/**
 * "How reliable" for a result that already has its workings (audit P1.5): the same
 * inputs, read for where they came from, so the two panels can never disagree.
 */
export function workingsReliability(w: Workings, warningCount = 0, choices: string[] = []): Reliability {
  // `choices`: labels of settings that are the visitor's preference or only drive a side
  // test (a reserve to keep, a rate-rise line). A default there doesn't make the result
  // less certain, so they don't count towards the level.
  const used = [...w.entered, ...w.reference, ...w.assumed].filter((i) => !choices.includes(i.label))
  return reliability(used, warningCount)
}
