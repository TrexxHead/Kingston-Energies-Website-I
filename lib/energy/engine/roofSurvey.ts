import { type RoofType, isSloped } from './solar'

/**
 * Roof suitability questions and the confidence of a rooftop estimate
 * (audit §11.2, §11.4). Answers never change the kWh figure — we can't
 * quantify shade or structure from a questionnaire (shade marked on the roof
 * plan is worked out in surroundings.ts) — they decide what the
 * site survey must check and how much to trust the estimate. "Not sure"
 * stays unknown.
 */

export type Answer<T extends string> = T | 'unsure' | undefined
export interface RoofAnswers {
  age?: Answer<'under_5' | '5_15' | 'over_15'>
  shading?: Answer<'none' | 'some' | 'heavy'>
  nearby?: Answer<'no' | 'yes'>
  structure?: Answer<'sound' | 'concerns'>
  coastal?: Answer<'no' | 'yes'>
}
export interface RoofContext {
  roofType: RoofType
  /** Zinc only. */
  zincCondition?: 'good' | 'worn' | 'unsure'
  pitchDeg?: number
  /** Aspect of the main sun-facing face (0 = south, ±180 = north). */
  aspectDeg?: number
  /** True once the visitor has listed what's on the roof (or said nothing is). */
  equipmentChecked: boolean
  /** Share of the year's sun lost to what the visitor marked round the roof; undefined when nothing was marked or ruled out. */
  shadeLost?: number
  /** The home shares a wall or roof with a neighbour. */
  attached?: boolean
}

export type RoofCheckStatus = 'ok' | 'check' | 'concern' | 'unknown'
export interface SuitabilityCheck {
  id: string
  topic: string
  status: RoofCheckStatus
  text: string
}

export const ROOF_QUESTIONS: { id: keyof RoofAnswers; q: string; options: [string, string][] }[] = [
  { id: 'age', q: 'How old is the roof?', options: [['under_5', 'Under 5 years'], ['5_15', '5–15 years'], ['over_15', 'Over 15 years'], ['unsure', 'Not sure']] },
  { id: 'shading', q: 'Does anything shade the roof between 9 am and 3 pm?', options: [['none', 'No shade'], ['some', 'Some, part of the day'], ['heavy', 'Much of the day'], ['unsure', 'Not sure']] },
  { id: 'nearby', q: 'Are there tall trees or taller buildings close by?', options: [['no', 'No'], ['yes', 'Yes'], ['unsure', 'Not sure']] },
  { id: 'structure', q: 'Any sagging, soft spots, termites or leaks under the roof?', options: [['sound', 'No, it’s sound'], ['concerns', 'Yes, some'], ['unsure', 'Not sure']] },
  { id: 'coastal', q: 'Is the house within about 1 km of the sea?', options: [['no', 'No'], ['yes', 'Yes'], ['unsure', 'Not sure']] },
]

export function roofSuitability(a: RoofAnswers, c: RoofContext): SuitabilityCheck[] {
  const out: SuitabilityCheck[] = []
  const push = (id: string, topic: string, status: RoofCheckStatus, text: string) => out.push({ id, topic, status, text })

  if (c.roofType === 'zinc') {
    if (c.zincCondition === 'good') push('material', 'Roof material', 'ok', 'Zinc in good condition — rails fix through the sheets into the purlins; the survey checks the structure underneath.')
    else if (c.zincCondition === 'worn') push('material', 'Roof material', 'concern', 'Rusty or leaking zinc should be replaced before panels go on — removing panels later to re-roof costs more.')
    else push('material', 'Roof material', 'unknown', 'Zinc condition not known — the survey checks for rust, leaks and loose fixings.')
  } else if (c.roofType === 'flat') push('material', 'Roof material', 'ok', 'Flat concrete — panels sit on tilted frames; any leaks in the slab should be sealed first.')
  else push('material', 'Roof material', 'ok', 'Shingle or tile — rails fix into the rafters with flashing to keep it watertight.')

  if (a.age === 'over_15') push('age', 'Roof age', 'check', 'Over 15 years old — it may need repair or replacement within the panels’ 25-year life. Re-roofing first avoids taking panels down later.')
  else if (a.age === 'under_5' || a.age === '5_15') push('age', 'Roof age', 'ok', a.age === 'under_5' ? 'Under 5 years old.' : '5–15 years old — the survey checks remaining life.')
  else push('age', 'Roof age', 'unknown', 'Roof age not known — the survey checks it.')

  if (isSloped(c.roofType) && c.pitchDeg != null && c.pitchDeg > 35) push('pitch', 'Roof pitch', 'check', `A ${Math.round(c.pitchDeg)}° pitch is steep — installers need extra safety equipment, which can add to the price.`)
  if (isSloped(c.roofType) && c.aspectDeg != null && Math.abs(c.aspectDeg) >= 135)
    push('orientation', 'Orientation', 'check', 'The best face points north, away from the sun — output is lower (already in the estimate).')

  // What's worked out from the picture beats a general answer.
  if (c.shadeLost != null && (c.shadeLost > 0.004 || !a.shading)) push('shading', 'Shading', c.shadeLost > 0.2 ? 'concern' : c.shadeLost > 0.05 ? 'check' : 'ok', c.shadeLost < 0.005 ? 'Nothing you marked shades the panels.' : `What you marked takes about ${Math.max(1, Math.round(c.shadeLost * 100))}% off the year (already in the estimate).`)
  else if (a.shading === 'none') push('shading', 'Shading', 'ok', 'No shade reported.')
  else if (a.shading === 'some') push('shading', 'Shading', 'check', 'Part-day shade cuts output by more than the share of roof it covers. The estimate only takes off what you mark round your roof — the survey measures the rest.')
  else if (a.shading === 'heavy') push('shading', 'Shading', 'concern', 'Shade for much of the day can make the roof unsuitable, or need optimisers or a different spot. Expect less than this estimate.')
  else push('shading', 'Shading', 'unknown', 'Shade not known. The estimate assumes none — the survey measures it.')

  if (a.nearby === 'yes') push('nearby', 'Trees and buildings', 'check', 'Tall trees or buildings nearby can shade panels in the morning or afternoon, and more in winter when the sun sits lower in the south.')
  else if (a.nearby === 'no') push('nearby', 'Trees and buildings', 'ok', 'Nothing tall close by.')
  else if (c.shadeLost != null) push('nearby', 'Trees and buildings', 'ok', 'You told us about the buildings and trees round your roof.')
  else push('nearby', 'Trees and buildings', 'unknown', 'Not known whether trees or buildings will shade the roof.')

  if (c.attached) push('attached', 'Attached home', 'check', 'You share a wall with a neighbour. Agree roof access and cable routes with them, and check with the strata or scheme if there is one.')

  if (a.structure === 'concerns') push('structure', 'Structure', 'concern', 'Sagging, soft spots, termites or leaks must be fixed before panels — they add weight and wind load.')
  else if (a.structure === 'sound') push('structure', 'Structure', 'ok', 'No structural problems reported; the survey confirms it can carry the panels and their wind load.')
  else push('structure', 'Structure', 'unknown', 'Structure not known — the survey checks it can carry the panels.')

  if (a.coastal === 'yes') push('coastal', 'Salt air', 'check', 'Near the sea, salt air corrodes fixings — stainless or coated hardware and regular rinsing are needed.')
  else if (a.coastal === 'no') push('coastal', 'Salt air', 'ok', 'Not close to the sea.')
  else push('coastal', 'Salt air', 'unknown', 'Distance from the sea not known — it decides the hardware used.')

  if (c.equipmentChecked) push('equipment', 'Tanks and equipment', 'ok', 'Rooftop equipment listed and allowed for.')
  else push('equipment', 'Tanks and equipment', 'unknown', 'Tell us what’s on the roof (tanks, AC units, a solar water heater) — none is allowed for yet.')
  return out
}

export type RoofConfidence = 'low' | 'moderate' | 'improved' | 'verified'
export const CONFIDENCE_LABEL: Record<RoofConfidence, string> = { low: 'Low', moderate: 'Moderate', improved: 'Improved', verified: 'Professionally verified' }

export interface ConfidenceInput {
  /** How the roof's shape was found. */
  outline: 'map_footprint' | 'drawn' | 'measured'
  /** True when the visitor looked at satellite imagery while choosing the roof. */
  imagery: boolean
  checks: SuitabilityCheck[]
  /** Only set from a completed site survey — never by the public tool. */
  siteSurveyed?: boolean
}
export interface ConfidenceResult {
  level: RoofConfidence
  reasons: string[]
  /** What would raise it to the next level. */
  next: string[]
}

/**
 * Low: a map outline and defaults. Moderate: the outline was confirmed
 * (drawn, measured or checked on imagery) or most questions answered.
 * Improved: confirmed outline + equipment listed + shade known + at most one
 * unknown. Professionally verified: after a site survey only.
 */
export function roofConfidence(i: ConfidenceInput): ConfidenceResult {
  if (i.siteSurveyed) return { level: 'verified', reasons: ['Measured and checked on site by our team.'], next: [] }
  const unknown = i.checks.filter((c) => c.status === 'unknown')
  const answered = i.checks.length - unknown.length
  const confirmed = i.outline !== 'map_footprint' || i.imagery
  const equipment = i.checks.find((c) => c.id === 'equipment')?.status === 'ok'
  const shade = i.checks.find((c) => c.id === 'shading')?.status !== 'unknown'
  const reasons: string[] = [
    i.outline === 'measured' ? 'Roof measured by you.' : i.outline === 'drawn' ? 'Outline drawn or edited by you.' : i.imagery ? 'Map outline checked against satellite imagery.' : 'Map building outline, not yet checked.',
    `${answered} of ${i.checks.length} roof checks answered.`,
  ]
  const next: string[] = []
  if (!confirmed) next.push('Check the outline on satellite view, redraw it, or enter measurements.')
  if (!equipment) next.push('List what’s on the roof (or say nothing is).')
  if (!shade) next.push('Say whether anything shades the roof.')
  if (unknown.length > 1) next.push(`Answer the remaining questions (${unknown.length} unknown).`)
  if (confirmed && equipment && shade && unknown.length <= 1) return { level: 'improved', reasons, next: ['Book a site survey for a professionally verified design.'] }
  if (confirmed || answered >= 4) return { level: 'moderate', reasons, next }
  return { level: 'low', reasons, next }
}
