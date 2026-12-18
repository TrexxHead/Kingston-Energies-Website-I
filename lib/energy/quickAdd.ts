import { BUSINESS_LIBRARY, HOUSEHOLD_LIBRARY } from '@/lib/energyCheckup/applianceLibrary'
import { newClientId, type ProfileDevice } from './profileSchema'

/**
 * One-tap starter equipment for /my-energy. Wattages and hours come from the
 * site's existing curated reference table (lib/energyCheckup/applianceLibrary)
 * and are ALWAYS marked basis "assumed", so results show the wide uncertainty
 * band until the customer replaces them with their own label or meter reading.
 * Nothing here is a product specification.
 */

export const QUICK_ADD_SOURCE = 'Typical value from the Kingston Energies reference table — replace with your label reading'

/** Assumed compressor duty cycle for a household fridge/freezer (mid-range of 35–60%). */
export const ASSUMED_FRIDGE_DUTY_PCT = 40

interface QuickItem {
  key: string
  libraryId: string
  name: string
  category: ProfileDevice['category']
  kind: 'steady' | 'cycling'
  motor?: boolean
  quantity?: number
  group: QuickGroup
}

export type QuickGroup = 'Essentials' | 'Kitchen' | 'Laundry & water' | 'Living' | 'Outside & security' | 'Business'
export const QUICK_GROUPS: QuickGroup[] = ['Essentials', 'Kitchen', 'Laundry & water', 'Living', 'Outside & security', 'Business']

/** Typical figures from the reference table — every one marked "Assumed" until the customer checks the label. */
export const QUICK_ITEMS: QuickItem[] = [
  { key: 'fridge', libraryId: 'fridge', name: 'Refrigerator', category: 'refrigeration', kind: 'cycling', motor: true, group: 'Essentials' },
  { key: 'router', libraryId: 'wifiRouter', name: 'Wi-Fi router', category: 'networking', kind: 'steady', group: 'Essentials' },
  { key: 'lights', libraryId: 'lighting', name: 'LED lights', category: 'lighting', kind: 'steady', group: 'Essentials' },
  { key: 'fan', libraryId: 'fans', name: 'Fan', category: 'cooling', kind: 'steady', quantity: 1, group: 'Essentials' },
  { key: 'charging', libraryId: 'charging', name: 'Phone charging', category: 'electronics', kind: 'steady', group: 'Essentials' },
  { key: 'freezer', libraryId: 'chestFreezer', name: 'Chest freezer', category: 'refrigeration', kind: 'cycling', motor: true, group: 'Kitchen' },
  { key: 'microwave', libraryId: 'microwave', name: 'Microwave', category: 'cooking', kind: 'steady', quantity: 1, group: 'Kitchen' },
  { key: 'stove', libraryId: 'stove', name: 'Electric stove / oven', category: 'cooking', kind: 'steady', group: 'Kitchen' },
  { key: 'ricecooker', libraryId: 'riceCooker', name: 'Rice cooker', category: 'cooking', kind: 'steady', quantity: 1, group: 'Kitchen' },
  { key: 'airfryer', libraryId: 'airFryer', name: 'Air fryer', category: 'cooking', kind: 'steady', quantity: 1, group: 'Kitchen' },
  { key: 'kettle', libraryId: 'kettle', name: 'Electric kettle', category: 'cooking', kind: 'steady', quantity: 1, group: 'Kitchen' },
  { key: 'washer', libraryId: 'washer', name: 'Washing machine', category: 'motor', kind: 'steady', motor: true, group: 'Laundry & water' },
  { key: 'iron', libraryId: 'iron', name: 'Iron', category: 'other', kind: 'steady', group: 'Laundry & water' },
  { key: 'pump', libraryId: 'pump', name: 'Water pump', category: 'motor', kind: 'steady', motor: true, quantity: 1, group: 'Laundry & water' },
  { key: 'tv', libraryId: 'tv', name: 'TV', category: 'electronics', kind: 'steady', group: 'Living' },
  { key: 'computer', libraryId: 'computers', name: 'Computer / laptop', category: 'electronics', kind: 'steady', quantity: 1, group: 'Living' },
  { key: 'console', libraryId: 'gameConsole', name: 'Game console', category: 'electronics', kind: 'steady', quantity: 1, group: 'Living' },
  { key: 'cameras', libraryId: 'securityCameras', name: 'Security cameras', category: 'electronics', kind: 'steady', quantity: 1, group: 'Outside & security' },
  { key: 'outdoor', libraryId: 'outdoorLighting', name: 'Outdoor / security lights', category: 'lighting', kind: 'steady', quantity: 1, group: 'Outside & security' },
  { key: 'gate', libraryId: 'gateMotor', name: 'Electric gate', category: 'motor', kind: 'steady', motor: true, quantity: 1, group: 'Outside & security' },
  { key: 'display', libraryId: 'coolers', name: 'Display cooler / case', category: 'refrigeration', kind: 'cycling', motor: true, quantity: 1, group: 'Business' },
  { key: 'walkin', libraryId: 'walkIn', name: 'Walk-in cold room', category: 'refrigeration', kind: 'cycling', motor: true, quantity: 1, group: 'Business' },
  { key: 'pos', libraryId: 'pos', name: 'POS / till', category: 'electronics', kind: 'steady', quantity: 1, group: 'Business' },
  { key: 'signage', libraryId: 'signage', name: 'Signage & shop lighting', category: 'lighting', kind: 'steady', quantity: 1, group: 'Business' },
  { key: 'kitchenequip', libraryId: 'kitchenEquip', name: 'Commercial kitchen equipment', category: 'cooking', kind: 'steady', quantity: 1, group: 'Business' },
]

/**
 * Presets that need a label reading before they can count: there is no
 * honest "typical" figure for them, so they open the form instead.
 */
export const LABEL_PRESETS: { key: string; name: string; category: ProfileDevice['category']; model: 'cooling' | 'steady'; motor: boolean; btu?: number; inverter?: boolean; hint: string; group: QuickGroup }[] = [
  { key: 'ac9', name: 'AC 9,000 BTU (inverter)', category: 'cooling', model: 'cooling', motor: true, btu: 9000, inverter: true, hint: 'Add the input watts or EER from its label.', group: 'Essentials' },
  { key: 'ac12', name: 'AC 12,000 BTU (inverter)', category: 'cooling', model: 'cooling', motor: true, btu: 12000, inverter: true, hint: 'Add the input watts or EER from its label.', group: 'Essentials' },
  { key: 'ac12n', name: 'AC 12,000 BTU (non-inverter)', category: 'cooling', model: 'cooling', motor: true, btu: 12000, inverter: false, hint: 'Add the input watts or EER from its label.', group: 'Essentials' },
  { key: 'ac18', name: 'AC 18,000 BTU', category: 'cooling', model: 'cooling', motor: true, btu: 18000, hint: 'Add the input watts or EER from its label.', group: 'Essentials' },
  { key: 'ac24', name: 'AC 24,000 BTU', category: 'cooling', model: 'cooling', motor: true, btu: 24000, hint: 'Add the input watts or EER from its label.', group: 'Essentials' },
  { key: 'heater', name: 'Instant water heater', category: 'water', model: 'steady', motor: false, hint: 'Its watts are on the unit’s label — one of the biggest loads in a home.', group: 'Laundry & water' },
  { key: 'shower', name: 'Electric shower', category: 'water', model: 'steady', motor: false, hint: 'Its watts are on the unit’s label — one of the biggest loads in a home.', group: 'Laundry & water' },
]

const LED_WATTS = 9 // the reference table's LED value for "lit rooms"

export function quickAddDevice(key: string): ProfileDevice | null {
  const item = QUICK_ITEMS.find((i) => i.key === key)
  const lib = item && [...HOUSEHOLD_LIBRARY, ...BUSINESS_LIBRARY].find((a) => a.id === item.libraryId)
  if (!item || !lib) return null
  const watts = lib.watts ?? (lib.id === 'lighting' ? LED_WATTS : null)
  if (watts == null) return null
  const assumed = (value: number) => ({ value, basis: 'assumed' as const, source: QUICK_ADD_SOURCE })
  const load: ProfileDevice['load'] =
    item.kind === 'cycling'
      ? { kind: 'cycling', runningWatts: assumed(watts), dutyCyclePct: assumed(ASSUMED_FRIDGE_DUTY_PCT) }
      : { kind: 'steady', watts: assumed(watts), hoursPerDay: assumed(lib.defaultHoursPerDay) }
  return {
    clientId: newClientId('dev'),
    name: item.name,
    category: item.category,
    quantity: item.quantity ?? Math.max(1, lib.defaultCount),
    load,
    motorLoad: !!item.motor,
  }
}
