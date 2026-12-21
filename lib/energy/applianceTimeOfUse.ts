import { evaluateScenario, timeOfUseSplit, type CalcResult, type TimeOfUseSplit, type ScenarioDevice } from './engine'
import { scenarioDevices, type EnergyProfile, type ProfileProperty } from './profileSchema'
import { propertyDevices } from './dashboard'

/**
 * The daytime / after-dark split of the saved appliance list (audit §8.3), for the
 * solar tools. Uses the same appliances as the solar designer's "my equipment"
 * total: the first property with appliances, through its first scenario if it has one.
 */
export function applianceTimeOfUse(profile: EnergyProfile | null): { property: string; split: CalcResult<TimeOfUseSplit> } | null {
  const prop = profile?.properties.find((p) => p.devices.length) as ProfileProperty | undefined
  if (!prop) return null
  const devices: ScenarioDevice[] = prop.scenarios.length ? scenarioDevices(prop, prop.scenarios[0]) : propertyDevices(prop)
  const totals = evaluateScenario(devices)
  if (!totals.ok) return { property: prop.name, split: totals }
  const meta = new Map(prop.devices.map((d) => [d.clientId, d.load.meta?.timeOfUse]))
  const items = totals.value.devices
    .filter((d) => d.kwhPerDay)
    .map((d) => ({ name: d.name, kwhPerDay: d.kwhPerDay!.base, timeOfUse: meta.get(d.deviceId) }))
  return { property: prop.name, split: timeOfUseSplit(items) }
}
