import { z } from 'zod'
import type { DailyReading } from '@/lib/energy/engine/health'

/**
 * Reading daily solar production from a screenshot of an inverter app
 * (audit §12.3). Same path as the bill reader: the model fills this schema,
 * each value says how sure it is, and nothing is used until the visitor has
 * checked the table. Only production is asked for — no serial numbers,
 * account names or locations.
 */
export const productionReadingSchema = z.object({
  isProductionScreen: z.boolean(),
  unit: z.enum(['kWh', 'Wh', 'MWh', 'unknown']),
  granularity: z.enum(['daily', 'monthly', 'other']),
  /** "YYYY-MM" if the screen shows which month the daily bars are for. */
  month: z.string().nullable(),
  days: z
    .array(
      z.object({
        /** YYYY-MM-DD only when the full date can be read or worked out from the screen. */
        date: z.string().nullable(),
        dayOfMonth: z.number().int().nullable(),
        value: z.number(),
        confidence: z.enum(['high', 'medium', 'low']),
      }),
    )
    .max(62),
  notes: z.string().nullable(),
})
export type ProductionReading = z.infer<typeof productionReadingSchema>

export const PRODUCTION_READING_PROMPT = `This is a screenshot from a solar inverter or monitoring app (for example Growatt, Deye/Solarman, SolarEdge, Victron, Huawei FusionSolar, Enphase, Sungrow).
Read the SOLAR PRODUCTION (PV yield / generation / "produced") for each DAY shown — not consumption, grid import/export or battery figures.
- isProductionScreen: false if this is not a solar production screen.
- granularity: "daily" only if the values are per day; "monthly" if each bar is a month; otherwise "other". Return days only for daily data.
- unit: the energy unit shown for the values.
- month: "YYYY-MM" if the screen shows which month and year the days belong to, else null.
- For each day: dayOfMonth if shown, date as YYYY-MM-DD only if you can tell the full date, the value as printed (or read from a labelled bar or table — do not estimate bar heights without labels; leave such days out), and your confidence.
- Never invent days or values that aren't visible. notes: anything the person should check (e.g. "values read from tooltips", "year not shown").`

export function toReadings(r: ProductionReading, fallbackMonth: string | null): { readings: DailyReading[]; unresolved: number } {
  const scale = r.unit === 'Wh' ? 1 / 1000 : r.unit === 'MWh' ? 1000 : 1
  const month = r.month && /^\d{4}-\d{2}$/.test(r.month) ? r.month : fallbackMonth
  let unresolved = 0
  const readings: DailyReading[] = []
  for (const d of r.days) {
    let date = d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : null
    if (!date && month && d.dayOfMonth && d.dayOfMonth >= 1 && d.dayOfMonth <= 31) date = `${month}-${String(d.dayOfMonth).padStart(2, '0')}`
    if (!date || !Number.isFinite(d.value) || d.value < 0) {
      unresolved++
      continue
    }
    readings.push({ date, kwh: d.value * scale })
  }
  return { readings, unresolved }
}
