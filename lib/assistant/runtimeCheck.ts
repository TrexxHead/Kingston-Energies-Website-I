import { runtime, checkContinuousOutput, checkSurge, type CapacityBasis, type EvidenceBasis } from '@/lib/energy/engine'

/**
 * The assistant's "will it run my …" answer (audit §22.3). It runs the
 * same engine as the site's backup calculator, and only on figures the
 * customer or a product's listed specs supplied. Anything missing comes
 * back as a list of questions, never as a guess.
 */

export interface RuntimeCheckInput {
  capacityWh?: number
  capacityBasis?: CapacityBasis
  capacitySource?: 'customer' | 'product_listing'
  continuousWatts?: number
  surgeWatts?: number
  outputPath?: 'ac' | 'dc'
  appliances?: { name: string; watts?: number; startupWatts?: number; hoursRunning?: number }[]
}

export interface RuntimeCheckOutput {
  ok: boolean
  missing: string[]
  canRunAtOnce?: { status: string; detail: string }
  canStartMotor?: { status: string; detail: string }
  hours?: { low: number; base: number; high: number }
  simultaneousWatts?: number
  assumptions: string[]
  warnings: string[]
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function runtimeCheck(input: RuntimeCheckInput): RuntimeCheckOutput {
  const missing: string[] = []
  const apps = input.appliances ?? []
  if (!input.capacityWh || input.capacityWh <= 0) missing.push('battery capacity in Wh (from the label or the product page)')
  if (apps.length === 0) missing.push('which appliances should run')
  for (const a of apps) if (!a.watts || a.watts <= 0) missing.push(`running watts of the ${a.name} (from its label)`)
  if (input.outputPath !== 'dc' && !input.continuousWatts) missing.push('the battery’s continuous AC output in watts')
  if (missing.length) return { ok: false, missing, assumptions: [], warnings: [] }

  const basis: EvidenceBasis = input.capacitySource === 'product_listing' ? 'manufacturer' : 'customer_entered'
  const total = apps.reduce((s, a) => s + (a.watts ?? 0), 0)
  // Average load: an appliance that runs part of the time counts for that share (duty cycle), else in full.
  const avg = apps.reduce((s, a) => s + (a.watts ?? 0) * Math.min(1, Math.max(0, a.hoursRunning != null ? a.hoursRunning / 24 : 1)), 0)
  const source = {
    capacityWh: { value: input.capacityWh!, basis },
    capacityBasis: input.capacityBasis ?? 'nominal',
    ...(input.continuousWatts ? { continuousWatts: { value: input.continuousWatts, basis } } : {}),
    ...(input.surgeWatts ? { surgeWatts: { value: input.surgeWatts, basis } } : {}),
  }
  const r = runtime({ source, outputPath: input.outputPath ?? 'ac', averageLoadWatts: { low: avg * 0.9, base: avg, high: avg * 1.1 }, loadBasis: 'customer_entered' })
  const cont = input.outputPath === 'dc' ? undefined : checkContinuousOutput(source, total)
  // Largest start-up: the motor that starts while everything else runs.
  const motors = apps.filter((a) => a.startupWatts && a.startupWatts > (a.watts ?? 0))
  const peak = motors.length ? Math.max(...motors.map((m) => total - (m.watts ?? 0) + m.startupWatts!)) : 0
  const motorUnknown = apps.some((a) => /\b(fridge|refrigerator|freezer|pump|ac|a\/c|air ?con\w*|compressor|motor|washer|washing machine)\b/i.test(a.name) && !a.startupWatts)
  const surge = checkSurge(source, motorUnknown ? null : peak)
  if (!r.ok) return { ok: false, missing: [r.message], assumptions: [], warnings: [] }
  return {
    ok: true,
    missing: [],
    simultaneousWatts: Math.round(total),
    canRunAtOnce: cont && { status: cont.status, detail: cont.detail },
    canStartMotor: { status: surge.status, detail: surge.detail },
    hours: { low: round1(r.value.hours.low), base: round1(r.value.hours.base), high: round1(r.value.hours.high) },
    assumptions: r.assumptions.map((a) => (a.value != null ? `${a.description} (${a.value}${a.unit ? ` ${a.unit}` : ''})` : a.description)),
    warnings: [
      ...r.warnings,
      ...(cont?.status === 'fail' ? ['It can’t run these at the same time, so the hours don’t apply until the load is cut.'] : []),
    ],
  }
}
