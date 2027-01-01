/**
 * "How reliable is this?" for calculator results (audit §23.4, P1.5).
 *
 * This is not a statistical confidence figure. It only states, in words, where each
 * input came from, so a result is never presented as more certain than what it
 * was built on:
 *  - entered:   the visitor typed it (their bill, their car, their quote)
 *  - reference: an approved published record (JPS tariff, pump price, operator price)
 *  - assumed:   a stated default the calculator filled in because nothing was given
 */

export type InputSource = 'entered' | 'reference' | 'assumed'

export interface SourcedInput {
  label: string
  source: InputSource
  /** The figure as shown to the visitor, e.g. "300 km" — used by "How this was worked out". */
  value?: string
}

export type ReliabilityLevel = 'solid' | 'estimate' | 'rough'

export interface Reliability {
  level: ReliabilityLevel
  headline: string
  entered: string[]
  reference: string[]
  assumed: string[]
}

export const RELIABILITY_LABEL: Record<ReliabilityLevel, string> = {
  solid: 'Built on your figures',
  estimate: 'Estimate',
  rough: 'Rough guide',
}

/**
 * - solid:    nothing assumed and no warnings raised
 * - estimate: one assumed figure, or warnings raised
 * - rough:    two or more assumed figures
 */
export function reliability(inputs: SourcedInput[], warningCount = 0): Reliability {
  const pick = (s: InputSource) => inputs.filter((i) => i.source === s).map((i) => i.label)
  const entered = pick('entered')
  const reference = pick('reference')
  const assumed = pick('assumed')
  const level: ReliabilityLevel = assumed.length >= 2 ? 'rough' : assumed.length === 1 || warningCount > 0 ? 'estimate' : 'solid'
  const headline =
    level === 'solid'
      ? reference.length
        ? 'Uses only the figures you entered and approved published prices.'
        : 'Uses only the figures you entered.'
      : level === 'estimate'
        ? assumed.length
          ? `One figure is assumed (${assumed[0].toLowerCase()}). Enter your own to firm it up.`
          : 'Uses your figures, but read the warnings before relying on it.'
        : `${assumed.length} figures are assumed. Treat this as a rough guide until you add your own.`
  return { level, headline, entered, reference, assumed }
}
