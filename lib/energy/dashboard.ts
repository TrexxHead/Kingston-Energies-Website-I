import { DAYS_PER_MONTH, evaluateScenario, explainUsage, type CapacityBasis, type LoadModel, type ScenarioDevice, type UsageExplanation, type Evidenced } from './engine'
import type { ProfileProperty } from './profileSchema'
import { backupEstimate } from '@/lib/storm/backup'

/**
 * My Energy dashboard (audit §8.1). Eight headline figures, each with where
 * it came from and how it was worked out. A figure we can't support from
 * what the customer has entered is returned as `value: null` with what it
 * needs — never a made-up number. All maths goes through lib/energy/engine.
 */

export interface DashBill {
  periodStart: string
  periodEnd: string
  kwh: number
  days: number
  currentCharges: number
  readingType: 'actual' | 'estimated' | 'unknown'
}

export interface DashBattery {
  cap: string
  basis: CapacityBasis
  path: 'ac' | 'dc'
  cont?: string
  surge?: string
  reserve?: string
}

export interface DashInput {
  property: ProfileProperty | null
  bills: DashBill[]
  battery: DashBattery | null
  solar: { kwp: number; annualKwh: number | null; date: string } | null
  storm: { done: number; total: number }
}

export interface Metric {
  id: 'month_kwh' | 'day_kwh' | 'month_cost' | 'top' | 'backup' | 'solar' | 'storm' | 'savings'
  label: string
  value: string | null
  detail?: string
  needs?: string
  href: string
  how: string[]
}

const n = (v: number, dp = 0) => v.toLocaleString('en-JM', { maximumFractionDigits: dp, minimumFractionDigits: 0 })

export function propertyDevices(p: ProfileProperty | null, onlyScenario?: string): ScenarioDevice[] {
  if (!p) return []
  const scn = onlyScenario ? p.scenarios.find((s) => s.clientId === onlyScenario) : null
  const ids = scn ? new Set(scn.items.map((i) => i.deviceClientId)) : null
  return p.devices
    .filter((d) => !ids || ids.has(d.clientId))
    .map((d) => ({
      deviceId: d.clientId,
      name: d.name,
      quantity: d.quantity,
      load: d.load as LoadModel,
      motorLoad: d.motorLoad,
      startupWatts: d.startupWatts as Evidenced | undefined,
      simultaneous: true,
      essential: true,
    }))
}

export function buildDashboard(input: DashInput): { metrics: Metric[]; reconcile: UsageExplanation | null; reconcileNote: string | null } {
  const bill = input.bills.length ? input.bills[input.bills.length - 1] : null
  const devices = propertyDevices(input.property)
  const scen = devices.length ? evaluateScenario(devices) : null
  const eq = scen && scen.ok && scen.value.kwhPerDay.base > 0 ? scen.value : null

  const perDay = bill && bill.days > 0 ? bill.kwh / bill.days : null
  const metrics: Metric[] = []

  // 1–2 Consumption.
  if (perDay != null) {
    const how = [`Your latest saved bill: ${n(bill!.kwh)} kWh over ${bill!.days} days (to ${bill!.periodEnd}) = ${n(perDay, 1)} kWh a day.`, `A month here is ${n(DAYS_PER_MONTH, 2)} days (365.25 ÷ 12).`]
    if (bill!.readingType !== 'actual') how.push('That bill’s meter reading may be estimated.')
    metrics.push({ id: 'month_kwh', label: 'Monthly electricity use', value: `${n(perDay * DAYS_PER_MONTH)} kWh`, detail: 'From your bill', href: '/bill-explainer', how })
    metrics.push({ id: 'day_kwh', label: 'Average daily use', value: `${n(perDay, 1)} kWh`, detail: 'From your bill', href: '/bill-explainer', how })
  } else if (eq) {
    const k = eq.kwhPerDay
    const how = [`Added up from the ${devices.length} item${devices.length === 1 ? '' : 's'} on your equipment list (watts × hours, duty cycles and meter readings).`, `Range ${n(k.low, 1)}–${n(k.high, 1)} kWh a day, reflecting how sure each figure is.`]
    if (eq.unresolved.length) how.push(`${eq.unresolved.map((u) => u.name).join(', ')} still need a figure and count as zero.`)
    // Seasonal appliances (audit §8.3): the headline is a month when everything on the list runs;
    // the year average scales each seasonal item by the months a year it's used.
    const seasonal = (input.property?.devices ?? [])
      .map((d) => ({ d, m: (d.load as { meta?: { monthsPerYear?: number } }).meta?.monthsPerYear }))
      .filter((x): x is { d: (typeof x)['d']; m: number } => x.m != null && x.m < 12)
    if (seasonal.length) {
      const off = seasonal.reduce((sum, { d, m }) => sum + (eq.devices.find((r) => r.deviceId === d.clientId)?.kwhPerDay?.base ?? 0) * (1 - m / 12), 0)
      how.push(`${seasonal.map(({ d, m }) => `${d.name} (${m} month${m === 1 ? '' : 's'} a year)`).join(', ')} ${seasonal.length === 1 ? 'isn’t' : 'aren’t'} used all year. This figure is a month when everything runs; averaged over the year it’s about ${n((k.base - off) * DAYS_PER_MONTH)} kWh a month.`)
    }
    metrics.push({ id: 'month_kwh', label: 'Monthly electricity use', value: `≈${n(k.base * DAYS_PER_MONTH)} kWh`, detail: 'Estimate from your equipment', href: '#properties', how })
    metrics.push({ id: 'day_kwh', label: 'Average daily use', value: `≈${n(k.base, 1)} kWh`, detail: 'Estimate from your equipment', href: '#properties', how })
  } else {
    const needs = 'Needs a bill or your equipment list'
    metrics.push({ id: 'month_kwh', label: 'Monthly electricity use', value: null, needs, href: '/bill-explainer', how: ['Save a bill in the Bill Explainer, or add what you run below.'] })
    metrics.push({ id: 'day_kwh', label: 'Average daily use', value: null, needs, href: '/bill-explainer', how: ['Save a bill in the Bill Explainer, or add what you run below.'] })
  }

  // 3 Cost.
  if (bill && bill.days > 0 && bill.currentCharges > 0) {
    const perMonth = (bill.currentCharges / bill.days) * DAYS_PER_MONTH
    metrics.push({
      id: 'month_cost', label: 'Monthly electricity cost', value: `J$${n(Math.round(perMonth / 10) * 10)}`, detail: 'From your bill', href: '/bill-explainer',
      how: [`Current charges J$${n(bill.currentCharges)} over ${bill.days} days, scaled to a ${n(DAYS_PER_MONTH, 2)}-day month.`, 'Arrears, credits and payments are left out — this is what the electricity itself cost.'],
    })
  } else {
    metrics.push({ id: 'month_cost', label: 'Monthly electricity cost', value: null, needs: 'Needs a bill', href: '/bill-explainer', how: ['We use the current charges on your JPS bill, not a tariff guess.'] })
  }

  // 4 Top appliance.
  const ranked = eq ? eq.devices.filter((d) => d.kwhPerDay).sort((a, b) => b.kwhPerDay!.base - a.kwhPerDay!.base) : []
  if (ranked.length) {
    const t = ranked[0]
    const share = t.kwhPerDay!.base / eq!.kwhPerDay.base
    metrics.push({
      id: 'top', label: 'Highest-use appliance', value: t.name, detail: `${n(share * 100)}% of your listed use`, href: '#properties',
      how: [`${t.name}: about ${n(t.kwhPerDay!.base, 2)} kWh a day of the ${n(eq!.kwhPerDay.base, 1)} kWh your list adds up to.`, 'Only what’s on your list counts — see “Your bill vs your equipment” for anything missing.'],
    })
  } else {
    metrics.push({ id: 'top', label: 'Highest-use appliance', value: null, needs: 'Needs your equipment list', href: '#properties', how: ['Add what you run below — quick add is fine to start.'] })
  }

  // 5 Backup.
  const storm = input.property?.scenarios.find((s) => s.kind === 'storm')
  const backupDevices = storm ? propertyDevices(input.property, storm.clientId) : devices
  const cap = Number(input.battery?.cap?.replace(/,/g, ''))
  if (input.battery && cap > 0 && backupDevices.length) {
    const est = backupEstimate(backupDevices, {
      capacityWh: cap,
      capacityBasis: input.battery.basis,
      outputPath: input.battery.path,
      continuousWatts: Number(input.battery.cont) || undefined,
      surgeWatts: Number(input.battery.surge) || undefined,
      reserveFraction: input.battery.reserve ? Number(input.battery.reserve) / 100 : undefined,
    })
    if (est.ok) {
      const h = est.value.hours
      const fmtH = (x: number) => (x >= 48 ? `${n(x / 24, 1)} days` : `${n(x, x < 10 ? 1 : 0)} h`)
      metrics.push({
        id: 'backup', label: 'Estimated backup time', value: `${fmtH(h.low)}–${fmtH(h.high)}`, detail: `${n(cap)} Wh battery`, href: '/storm-ready#backup-runtime',
        how: [`Your ${n(cap)} Wh battery (from the backup calculator) running ${storm ? `the “${storm.name}” scenario` : 'your whole equipment list'}.`, 'The range allows for the battery’s usable share, inverter losses and how sure each appliance figure is.', est.value.continuous.status === 'fail' ? `Warning: ${est.value.continuous.detail}` : est.value.continuous.detail],
      })
    } else {
      metrics.push({ id: 'backup', label: 'Estimated backup time', value: null, needs: est.message, href: '/storm-ready#backup-runtime', how: [est.message] })
    }
  } else {
    metrics.push({ id: 'backup', label: 'Estimated backup time', value: null, needs: input.battery && cap > 0 ? 'Needs your equipment list' : 'Needs a battery size', href: '/storm-ready#backup-runtime', how: ['Enter your battery or power station’s Wh in the backup calculator, and what you want to keep running.'] })
  }

  // 6 Solar.
  metrics.push(
    input.solar
      ? { id: 'solar', label: 'Solar potential', value: `${input.solar.kwp.toFixed(1)} kWp`, detail: input.solar.annualKwh ? `≈${n(input.solar.annualKwh)} kWh a year` : `Estimate from ${input.solar.date}`, href: '/solar', how: [`Your saved rooftop estimate from ${input.solar.date}: roof area, satellite sunshine data for the location, stated panel and usable-area assumptions.`, 'A site visit confirms shading, structure and wiring.'] }
      : { id: 'solar', label: 'Solar potential', value: null, needs: 'Needs a roof assessment', href: '/solar', how: ['Tap your roof on the map for an estimate in about a minute.'] },
  )

  // 7 Storm readiness.
  const pct = input.storm.total ? Math.round((input.storm.done / input.storm.total) * 100) : 0
  metrics.push({
    id: 'storm', label: 'Storm preparedness', value: input.storm.done ? `${pct}%` : null, needs: input.storm.done ? undefined : 'Checklist not started', detail: input.storm.done ? `${input.storm.done} of ${input.storm.total} checklist items` : undefined, href: '/storm-ready',
    how: [`Share of the Storm Ready checklist you’ve ticked (${input.storm.done} of ${input.storm.total}). It measures preparation steps, not how a storm will affect you.`],
  })

  // 8 Savings — only an assessment can size this honestly.
  metrics.push({ id: 'savings', label: 'Savings opportunity', value: null, needs: 'Needs an assessment', href: '/contact?topic=assessment', how: ['Savings depend on your tariff, what you run and when, and the fix (repair, replacement, solar). We don’t put a number on it without looking.', 'Start with “Your bill vs your equipment” below — the biggest items and any unexplained gap are where savings usually are.'] })

  // §8.6 Reconciliation.
  let reconcile: UsageExplanation | null = null
  let reconcileNote: string | null = null
  if (bill && eq) {
    const r = explainUsage(
      eq.devices.filter((d) => d.kwhPerDay).map((d) => ({ name: d.name, kwhPerDay: d.kwhPerDay! })),
      { periodStart: bill.periodStart, periodEnd: bill.periodEnd, kwh: bill.kwh, readingType: bill.readingType, currentCharges: bill.currentCharges },
      eq.unresolved.map((u) => u.name),
    )
    if (r.ok) reconcile = r.value
    else reconcileNote = r.message
  } else {
    reconcileNote = !bill ? 'Save a bill in the Bill Explainer to compare it with your equipment.' : 'Add your equipment to see how much of your bill it explains.'
  }
  return { metrics, reconcile, reconcileNote }
}

/** The figures a customer can fill in themselves; savings needs a visit, so it never counts against them. */
export function progressOf(metrics: Metric[]): { known: number; total: number } {
  const own = metrics.filter((m) => m.id !== 'savings')
  return { known: own.filter((m) => m.value).length, total: own.length }
}

/** The one thing to do next: whichever missing entry unlocks the most figures. */
export function nextStep(metrics: Metric[]): { href: string; title: string; why: string; cta: string } | null {
  const missing = (id: Metric['id']) => metrics.some((m) => m.id === id && !m.value)
  if (missing('month_cost')) return { href: '/bill-explainer', title: 'Read your latest JPS bill', why: 'One photo or app screenshot fills in your monthly use, daily use and cost.', cta: 'Add a bill' }
  if (missing('top')) return { href: '#quick-add', title: 'Tap what you own', why: 'We’ll show which appliance uses the most, and how much of your bill the list explains.', cta: 'Choose appliances' }
  if (missing('backup')) return { href: '/storm-ready#backup-runtime', title: 'See how long you’d last in an outage', why: 'Pick what must stay on and slide to your battery’s size.', cta: 'Try it' }
  if (missing('solar')) return { href: '/solar', title: 'See what your roof could make', why: 'Tap your roof on the satellite map; it takes about a minute.', cta: 'Find my roof' }
  if (missing('storm')) return { href: '/storm-ready', title: 'Start the storm checklist', why: 'Tick off what you have ready, and keep it on your phone.', cta: 'Open checklist' }
  return null
}
