/**
 * One place that says how available each Kingston Energies service is
 * (audit §3.5 / P0.8). Every page that mentions a service reads its status
 * from here, so the homepage, Services, Contact, /energy and the solar tools
 * can't disagree. Change a status here and it changes everywhere.
 *
 * OWNER DECISION: `solar_install` is set to the most conservative status that
 * matches the live site ("coming soon — register interest"). Move it to
 * 'pilot' or 'available' when installations are actually being taken.
 */
export type ServiceStatus = 'available' | 'free_tool' | 'pilot' | 'coming_soon' | 'in_development'

export const STATUS_LABEL: Record<ServiceStatus, string> = {
  available: 'Available now',
  free_tool: 'Free online tool',
  pilot: 'Pilot — limited availability',
  coming_soon: 'Coming soon',
  in_development: 'Under development',
}

/** What each status lets a customer do, shown under the badge. */
export const STATUS_MEANING: Record<ServiceStatus, string> = {
  available: 'You can buy or request this today.',
  free_tool: 'Use it online now, free, with no sign-up.',
  pilot: 'We’re taking a small number of customers while we scale up.',
  coming_soon: 'Not on sale yet — register your interest and we’ll contact you first.',
  in_development: 'A preview of something we’re building. Nothing is on sale.',
}

export type ServiceId =
  | 'shop'
  | 'delivery'
  | 'energy_tools'
  | 'solar_design_tool'
  | 'solar_install'
  | 'home_charger_install'
  | 'site_visits'
  | 'installer_directory'
  | 'business_assessment'
  | 'smart_energy'

export interface ServiceInfo {
  name: string
  status: ServiceStatus
  /** Primary action label for this status, e.g. "Register interest". */
  cta: string
}

export const SERVICES: Record<ServiceId, ServiceInfo> = {
  shop: { name: 'Power banks, chargers and power stations', status: 'available', cta: 'Shop now' },
  delivery: { name: 'Islandwide delivery', status: 'available', cta: 'Delivery rates' },
  energy_tools: { name: 'Energy tools (bill, backup, EV, storm)', status: 'free_tool', cta: 'Explore energy tools' },
  solar_design_tool: { name: 'Solar system designer', status: 'free_tool', cta: 'Design your system' },
  solar_install: { name: 'Solar installation', status: 'coming_soon', cta: 'Register interest' },
  home_charger_install: { name: 'Home EV charger installation', status: 'coming_soon', cta: 'Register interest' },
  site_visits: { name: 'Site visits and assessments', status: 'available', cta: 'Book a visit' },
  installer_directory: { name: 'Licensed installer directory', status: 'free_tool', cta: 'Find an installer' },
  business_assessment: { name: 'Business power continuity assessment', status: 'free_tool', cta: 'Estimate your outage cost' },
  smart_energy: { name: 'Smart energy and monitoring', status: 'in_development', cta: 'Read the roadmap' },
}

export const serviceStatus = (id: ServiceId) => SERVICES[id].status
export const serviceLabel = (id: ServiceId) => STATUS_LABEL[SERVICES[id].status]
/** True when customers can actually buy or request it today. */
export const canOrder = (id: ServiceId) => ['available', 'pilot'].includes(SERVICES[id].status)
