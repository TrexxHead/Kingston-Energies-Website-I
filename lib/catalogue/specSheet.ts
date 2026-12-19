import { HOUSEHOLD_LIBRARY } from '@/lib/energyCheckup/applianceLibrary'
import { ASSUMED_INVERTER_EFFICIENCY, ASSUMED_USABLE_FRACTION } from '@/lib/energy/engine/battery'
import { resolveAll, SPEC_FIELDS, type EvidenceRecord, type FieldState, type ProductKind, type ResolvedField } from './evidence'

/**
 * The customer-facing specification sheet for a product page (audit §5.2).
 *
 * Every row comes from the catalogue evidence. Only VERIFIED, unexpired
 * values are shown as facts; anything else reads "Not yet confirmed" — a
 * storefront listing claim is never promoted to a specification. Rows are
 * listed even when unknown, so the customer can see what we still owe them.
 */

export const NOT_CONFIRMED = 'Not yet confirmed'

export interface SpecRow {
  key: string
  label: string
  value: string | null
  state: FieldState
}

/** The order and wording the audit asks for on a power station page. */
const STATION_ROWS: { key: string; label: string }[] = [
  { key: 'manufacturer_model', label: 'Manufacturer model' },
  { key: 'battery_energy_wh', label: 'Battery energy (nominal)' },
  { key: 'usable_estimate', label: 'Estimated usable energy at the AC outlet' },
  { key: 'ac_continuous_w', label: 'Continuous AC output' },
  { key: 'ac_surge_w', label: 'Surge output' },
  { key: 'ac_output', label: 'AC output voltage and frequency' },
  { key: 'ac_waveform', label: 'Waveform' },
  { key: 'battery_chemistry', label: 'Battery chemistry' },
  { key: 'solar_input', label: 'Solar input range' },
  { key: 'ac_charge_time_h', label: 'Wall charging time' },
  { key: 'cycle_life', label: 'Cycle life' },
  { key: 'weight_kg', label: 'Weight' },
  { key: 'local_warranty', label: 'Warranty' },
]

const WAVEFORM: Record<string, string> = { pure_sine: 'Pure sine wave', modified_sine: 'Modified sine wave' }

const n = (v: number, dp = 0) => v.toLocaleString('en-JM', { maximumFractionDigits: dp })

function fieldText(r: ResolvedField, unit?: string): string | null {
  if (r.state !== 'verified') return null
  if (r.valueNum != null) return unit ? `${n(r.valueNum, 2)} ${unit}` : n(r.valueNum, 2)
  return r.valueText?.trim() || null
}

/** Usable AC energy range from a verified nominal Wh, using the engine's stated assumptions. */
export function usableAcRange(nominalWh: number): { low: number; high: number } {
  return {
    low: nominalWh * ASSUMED_USABLE_FRACTION.low * ASSUMED_INVERTER_EFFICIENCY.low,
    high: nominalWh * ASSUMED_USABLE_FRACTION.high * ASSUMED_INVERTER_EFFICIENCY.high,
  }
}

function stationRows(r: Record<string, ResolvedField>): SpecRow[] {
  return STATION_ROWS.map(({ key, label }) => {
    if (key === 'usable_estimate') {
      const wh = r.battery_energy_wh
      const basis = r.battery_energy_basis
      if (wh.state !== 'verified' || wh.valueNum == null) return { key, label, value: null, state: 'unknown' }
      if (basis?.state === 'verified' && basis.valueText === 'delivered_ac_measured') {
        return { key, label, value: `${n(wh.valueNum)} Wh (measured at the outlet)`, state: 'verified' }
      }
      const u = usableAcRange(wh.valueNum)
      return { key, label, value: `About ${n(Math.round(u.low / 10) * 10)}–${n(Math.round(u.high / 10) * 10)} Wh (estimate)`, state: 'verified' }
    }
    if (key === 'ac_surge_w') {
      const w = fieldText(r.ac_surge_w, 'W')
      if (!w) return { key, label, value: null, state: r.ac_surge_w.state }
      const ms = fieldText(r.ac_surge_duration_ms, 'ms')
      return { key, label, value: ms ? `${w} for ${ms}` : `${w} (duration not yet confirmed)`, state: 'verified' }
    }
    if (key === 'ac_output') {
      const v = fieldText(r.ac_output_voltage_v, 'V')
      const hz = fieldText(r.ac_output_frequency_hz)
      if (!v && !hz) return { key, label, value: null, state: r.ac_output_voltage_v.state }
      return { key, label, value: `${v ?? 'voltage ' + NOT_CONFIRMED.toLowerCase()} · ${hz ? hz.replace(/hz$/i, '') + ' Hz' : 'frequency ' + NOT_CONFIRMED.toLowerCase()}`, state: 'verified' }
    }
    if (key === 'ac_waveform') {
      const t = fieldText(r.ac_waveform)
      return { key, label, value: t ? WAVEFORM[t] ?? t : null, state: r.ac_waveform.state }
    }
    const def = SPEC_FIELDS.power_station.find((f) => f.key === key)
    const field = r[key]
    return { key, label, value: field ? fieldText(field, def?.unit) : null, state: field?.state ?? 'unknown' }
  })
}

/** Our own returns policy applies to every product, whatever the manufacturer's term. */
export const STORE_COVER = '14-day Kingston Energies cover; manufacturer’s term not yet confirmed'

export function specSheet(kind: ProductKind, evidence: EvidenceRecord[], now: Date): SpecRow[] {
  const resolved = resolveAll(kind, evidence, now)
  const rows =
    kind === 'power_station'
      ? stationRows(resolved)
      : SPEC_FIELDS[kind]
          .filter((f) => f.key !== 'region_variant')
          .map((f) => ({ key: f.key, label: f.label, value: fieldText(resolved[f.key], f.unit), state: resolved[f.key].state }))
  return rows.map((r) => (r.key === 'local_warranty' && !r.value ? { ...r, value: STORE_COVER } : r))
}

/** Verified figures that can pre-fill the backup calculator — nothing else. */
export interface BackupPrefill {
  wh: number | null
  basis: 'nominal' | 'usable_dc' | 'delivered_ac_measured'
  continuousW: number | null
  surgeW: number | null
}

export function backupPrefill(evidence: EvidenceRecord[], now: Date): BackupPrefill {
  const r = resolveAll('power_station', evidence, now)
  const num = (f: ResolvedField) => (f.state === 'verified' && f.valueNum != null && f.valueNum > 0 ? f.valueNum : null)
  const b = r.battery_energy_basis
  const basis = b.state === 'verified' && (b.valueText === 'usable_dc' || b.valueText === 'delivered_ac_measured') ? b.valueText : 'nominal'
  return { wh: num(r.battery_energy_wh), basis, continuousW: num(r.ac_continuous_w), surgeW: num(r.ac_surge_w) }
}

export function prefillQuery(p: BackupPrefill, productName: string): string {
  const q = new URLSearchParams({ product: productName })
  if (p.wh) q.set('wh', String(p.wh))
  if (p.wh) q.set('basis', p.basis)
  if (p.continuousW) q.set('cont', String(p.continuousW))
  if (p.surgeW) q.set('surge', String(p.surgeW))
  return q.toString()
}

/**
 * "What it can and can't run" — common appliances from the site's reference
 * table against the VERIFIED continuous (and, for motors, surge) output.
 * The appliance wattages are typical values, labelled as such; nothing is
 * listed at all until the output rating itself is verified.
 */
export interface PowerFit {
  name: string
  typicalWatts: number
  verdict: 'yes' | 'no' | 'check'
  why: string
}

const FIT_ITEMS = ['charging', 'fans', 'tv', 'computers', 'fridge', 'chestFreezer', 'washer', 'pump', 'microwave', 'iron', 'kettle'] as const

export function powerFit(p: BackupPrefill): PowerFit[] {
  if (!p.continuousW) return []
  const cont = p.continuousW
  return FIT_ITEMS.flatMap((id): PowerFit[] => {
    const a = HOUSEHOLD_LIBRARY.find((x) => x.id === id)
    if (!a || a.watts == null) return []
    const motor = a.loadType === 'surge' || a.loadType === 'cycling'
    if (a.watts > cont) return [{ name: a.displayName, typicalWatts: a.watts, verdict: 'no' as const, why: `Typical ${n(a.watts)} W is above the ${n(cont)} W continuous output.` }]
    if (motor) {
      const surge = p.surgeW ? `the ${n(p.surgeW)} W surge rating` : 'a surge rating we haven’t confirmed yet'
      return [{ name: a.displayName, typicalWatts: a.watts, verdict: 'check' as const, why: `Runs within the continuous output, but its motor needs a starting surge. Compare the starting figure on its label with ${surge}.` }]
    }
    return [{ name: a.displayName, typicalWatts: a.watts, verdict: 'yes' as const, why: `Typical ${n(a.watts)} W is within the ${n(cont)} W continuous output.` }]
  })
}
