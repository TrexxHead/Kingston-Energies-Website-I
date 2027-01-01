import type { BillComparison, BillSummary } from '@/lib/energy/engine/bills'
import { DAYS_PER_YEAR } from '@/lib/energy/engine/units'

/**
 * Bill interpretation in four parts (audit §9.2):
 *   A. What happened      — facts from the bill(s);
 *   B. Why it might have  — possibilities, never conclusions;
 *   C. What you can do    — practical next steps;
 *   D. What you could save — three stated reduction scenarios, priced.
 *
 * Nothing here says a bill or meter is wrong. The savings in D are "if you
 * cut X" scenarios with the price per kWh stated, not a prediction.
 */

export interface InterpretInput {
  summary: BillSummary
  comparison: BillComparison | null
  readingType: 'actual' | 'estimated' | 'unknown'
  /** The previous bill's reading type, when a previous bill is given. */
  previousReadingType?: 'actual' | 'estimated' | 'unknown'
  arrears: number
  /** Price of the LAST kWh from an approved tariff (preferred). */
  marginalPerKwh: number | null
  tariffName: string | null
}

export interface SavingScenario {
  label: 'Conservative' | 'Expected' | 'Optimistic'
  cutPct: number
  kwhPerMonth: number
  perMonth: number
  perYear: number
}

export interface Interpretation {
  what: string[]
  why: string[]
  todo: { text: string; href?: string }[]
  save: { scenarios: SavingScenario[]; pricePerKwh: number; priceSource: string; assumptions: string[] } | null
}

/** The reduction scenarios — policy, stated with every result. */
export const SAVING_CUTS = [
  { label: 'Conservative' as const, cutPct: 5 },
  { label: 'Expected' as const, cutPct: 10 },
  { label: 'Optimistic' as const, cutPct: 20 },
]

const j = (v: number) => `J$${Math.round(Math.abs(v)).toLocaleString('en-JM')}`
const k = (v: number, dp = 1) => v.toLocaleString('en-JM', { maximumFractionDigits: dp })

export function interpretBill(i: InterpretInput): Interpretation {
  const s = i.summary
  const c = i.comparison
  const what: string[] = [`You used ${k(s.kwh, 0)} kWh over ${s.days} days — ${k(s.kwhPerDay)} kWh a day.`]
  if (s.averageVariablePrice != null) what.push(`Your energy cost an average of J$${k(s.averageVariablePrice, 2)} per kWh${s.fixedKnown ? `, plus a ${j(s.fixedCharges)} customer charge` : ''}.`)
  if (c) {
    const dir = c.currentChargesChange >= 0 ? 'up' : 'down'
    what.push(`Current charges went ${dir} ${j(c.currentChargesChange)} on the previous bill.`)
    const parts = [
      { key: 'use', v: c.effects.consumption, t: 'how much you used' },
      { key: 'days', v: c.effects.period, t: 'the number of days billed' },
      { key: 'price', v: c.effects.price, t: 'the price per kWh' },
      { key: 'fixed', v: c.effects.fixed, t: 'fixed charges' },
    ].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
    if (Math.abs(parts[0].v) > 0) what.push(`The biggest part of that (${j(parts[0].v)} ${parts[0].v >= 0 ? 'more' : 'less'}) came from ${parts[0].t}.`)
  }
  if (i.arrears > 0) what.push(`${j(i.arrears)} of the amount due is a balance from before this period — it isn’t electricity used this month.`)

  const why: string[] = []
  if (c && c.effects.consumption > 0) {
    why.push('More cooling in hotter weather — air conditioners and fans running longer.')
    why.push('A new or extra appliance, more people at home, or a visitor’s devices.')
    why.push('A fridge or freezer working harder (worn door seal, overfilled, near a heat source).')
    why.push('A water heater or electric shower used more, or a pump cycling because of a leak.')
  }
  if (c && c.effects.period > 0) why.push(`This bill covers ${c.current.days - c.previous.days} more day${c.current.days - c.previous.days === 1 ? '' : 's'} than the last one.`)
  if (c && c.effects.price > 0) why.push('The per-kWh price rose — the fuel and IPP charge changes every month with fuel costs and the exchange rate.')
  if (i.readingType !== 'actual') why.push('This bill is based on an estimated reading; the next actual reading may correct it up or down.')
  if (c && i.previousReadingType === 'estimated' && i.readingType === 'actual') why.push('The previous bill used an estimated reading, so this actual reading may include a catch-up for use the estimate missed.')
  else if (c && i.previousReadingType === 'unknown' && c.effects.consumption > 0) why.push('If the previous bill was estimated, this one may include a catch-up.')
  if (!why.length) why.push(c ? 'Use and price held steady or fell — nothing on the bill points to a new cause.' : 'Add your previous bill to see what changed and why.')

  const todo: Interpretation['todo'] = [
    { text: 'List your biggest appliances in My Energy — it shows how much of this bill they explain.', href: '/my-energy?goal=spend' },
  ]
  if (i.readingType !== 'actual') todo.push({ text: 'Read your meter yourself and compare it with the bill; ask JPS for an actual reading if they differ.' })
  if (c && c.effects.consumption > 0) todo.push({ text: 'Check air-conditioner set points (around 24–25 °C) and that doors and windows are shut while it runs.' })
  todo.push({ text: 'Try a plug-in energy meter on the fridge, freezer and anything that runs for hours.' })
  todo.push({ text: 'Save each bill here to see your use month by month.' })

  let save: Interpretation['save'] = null
  const price = i.marginalPerKwh ?? s.averageVariablePrice
  if (price && price > 0 && s.kwhPerDay > 0) {
    const monthKwh = (s.kwhPerDay * DAYS_PER_YEAR) / 12
    save = {
      pricePerKwh: price,
      priceSource: i.marginalPerKwh ? `the price of your last kWh on the ${i.tariffName ?? 'approved'} tariff` : 'your bill’s average price per kWh — the real saving per kWh is often higher, because the last kWh is charged at the top rate',
      scenarios: SAVING_CUTS.map((x) => {
        const kwhPerMonth = monthKwh * (x.cutPct / 100)
        return { ...x, kwhPerMonth, perMonth: kwhPerMonth * price, perYear: kwhPerMonth * price * 12 }
      }),
      assumptions: [
        `Based on your current ${k(s.kwhPerDay)} kWh a day; a month is 365.25 ÷ 12 days.`,
        'Fixed charges don’t fall when you use less, so they’re left out.',
        'The fuel and IPP rate changes monthly, so actual savings will move with it.',
      ],
    }
  }
  return { what, why, todo, save }
}
