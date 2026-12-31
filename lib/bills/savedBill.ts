import { z } from 'zod'
import type { BillInput } from '@/lib/energy/engine/bills'
import { PARISHES } from '@/lib/map/parishes'

/** One bill's figures as they travel between the page, the API and the store. No names, accounts or addresses. */

export const MAX_BILLS = 36

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)) && s >= '2000-01-01' && s <= '2100-01-01', 'Not a date')
const amount = z.number().finite().min(0).max(100_000_000)

export const billFigures = z
  .object({
    periodStart: iso,
    periodEnd: iso,
    kwh: amount.max(5_000_000),
    readingType: z.enum(['actual', 'estimated', 'unknown']),
    currentCharges: amount,
    fixedCharges: amount.nullish(),
    arrears: amount.nullish(),
    credits: amount.nullish(),
    fuelRatePerKwh: z.number().finite().min(0).max(1000).nullish(),
    /** 'app' when it came from the JPS app's list: dates are when bills were made, and the amount isn't split up. */
    source: z.enum(['bill', 'app']).nullish(),
  })
  .refine((b) => b.periodEnd > b.periodStart && (Date.parse(b.periodEnd) - Date.parse(b.periodStart)) / 86_400_000 <= 62, 'A bill covers up to 62 days.')
  .refine((b) => (b.fixedCharges ?? 0) <= b.currentCharges, 'The customer charge can’t be more than the current charges.')
export type BillFigures = z.infer<typeof billFigures>

/** A bill on the customer's account. */
export interface SavedBill extends BillFigures {
  id: string
  hasFile: boolean
}

export const toBillInput = (b: BillFigures): BillInput => ({
  periodStart: b.periodStart,
  periodEnd: b.periodEnd,
  kwh: b.kwh,
  readingType: b.readingType,
  currentCharges: b.currentCharges,
  fixedCharges: b.fixedCharges ?? undefined,
  arrears: b.arrears ?? undefined,
  credits: b.credits ?? undefined,
  ...(b.source === 'app' ? { fromApp: true } : {}),
})

export const PEOPLE_BANDS = ['1', '2', '3-4', '5+'] as const
const parishNames = PARISHES.map((p) => p.name) as [string, ...string[]]
export const learnContext = z.object({ parish: z.enum(parishNames).nullish(), people: z.enum(PEOPLE_BANDS).nullish() })

export const READ_FIELDS = ['periodStart', 'periodEnd', 'kwh', 'readingType', 'currentCharges', 'fixedCharges'] as const
export const readOutcome = z.object({
  field: z.enum(READ_FIELDS),
  confidence: z.enum(['high', 'medium', 'low']),
  outcome: z.enum(['kept', 'corrected', 'missed']),
})
export type ReadOutcome = z.infer<typeof readOutcome>
