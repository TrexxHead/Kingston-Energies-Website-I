import type { EvidenceRecord, EvidenceSourceType, ProductKind } from './evidence'

/**
 * Specifications confirmed against a manufacturer document or the rating label
 * in our own product photo, with where each came from (checked 23 Dec 2026).
 * Used where Admin → Catalogue has no verified record for the same field.
 *
 * Only products whose exact model is certain are here. The Charmast listing is
 * deliberately absent: its photos show a different model (W1148, 10,000 mAh)
 * from the 10,400 mAh one it describes.
 */
interface Confirmed {
  kind: ProductKind
  /** The manufacturer's own user guide. */
  manualUrl?: string
  source: { type: EvidenceSourceType; url: string }
  values: Record<string, number | string>
}

const ANKER_GUIDE = 'https://salesforce-knowledge-download.s3.us-west-2.amazonaws.com/000017254/en_US/000017254.pdf'

export const CONFIRMED_SPECS: Record<string, Confirmed> = {
  // Anker calls the 548 a power bank: it has USB outputs only, so the AC
  // fields of a power station do not apply to it.
  st300: {
    kind: 'power_bank',
    manualUrl: ANKER_GUIDE,
    source: { type: 'manufacturer_doc', url: ANKER_GUIDE },
    values: {
      manufacturer_model: 'Anker 548 (PowerCore Reserve 192Wh), A1294',
      capacity_mah: 60000,
      battery_energy_wh: 192,
      usb_c_max_w: 60,
      total_output_w: 87,
      ports: '2 × USB-C out (60 W and 27 W), 2 × USB-A out (18 W each), 1 × XT60 solar in. No AC outlet.',
      port_sharing: 'Both USB-C: 87 W in total. All four ports: 80 W in total. The two USB-A ports, or the 27 W USB-C with a USB-A: 20 W in total.',
      charging_input: 'USB-C, up to 60 W',
      solar_input: '10–24 V, 3 A, 60 W at most (XT60 plug)',
      weight_kg: 2.315,
    },
  },
  pbmag: {
    kind: 'power_bank',
    source: { type: 'label_photo', url: '/images/ifidol-3.jpg' },
    values: {
      capacity_mah: 12000,
      battery_energy_wh: 46.2,
      cell_voltage_v: 3.85,
      usb_c_max_w: 20,
    },
  },
}

const VERIFIED_AT = '2026-12-23T00:00:00.000Z'

export function confirmedEvidence(catalogId: string): EvidenceRecord[] {
  const c = CONFIRMED_SPECS[catalogId]
  if (!c) return []
  return Object.entries(c.values).map(([field, v]) => ({
    id: `confirmed-${catalogId}-${field}`,
    field,
    valueNum: typeof v === 'number' ? v : null,
    valueText: typeof v === 'string' ? v : null,
    unit: null,
    sourceType: c.source.type,
    sourceUrl: c.source.url,
    reviewState: 'verified',
    verifiedAt: VERIFIED_AT,
    expiresAt: null,
  }))
}

/** Admin's verified records win; confirmed specs fill only the fields it has not verified. */
export function withConfirmed(catalogId: string, evidence: EvidenceRecord[]): EvidenceRecord[] {
  const done = new Set(evidence.filter((e) => e.reviewState === 'verified').map((e) => e.field))
  return [...evidence, ...confirmedEvidence(catalogId).filter((e) => !done.has(e.field))]
}

/** Text an older listing (or its database copy) still carries and that is known to be wrong → what to show. */
const WRONG_SPECS: Record<string, string> = {
  'PORTABLE POWER STATION · AC + USB-C': 'st300',
  'MAGSAFE · 16,000MAH · 22.5W USB-C': 'pbmag',
}
/** True when a stored spec line is one of the known-wrong ones for this product. */
export const isWrongSpec = (catalogId: string, spec: string | null | undefined) => !!spec && WRONG_SPECS[spec.trim()] === catalogId
