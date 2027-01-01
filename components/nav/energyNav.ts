import {
  Sparkles, Warehouse, PlugZap, Gauge, Sun, Receipt, Landmark, FileCheck2, MapPin, Car, CloudLightning, Tractor, BadgeCheck, CalendarCheck,
  HeartPulse, Route, Home, Building2, Wrench, BookOpen, HelpCircle, Milestone, BatteryCharging, Search, ZapOff, PackageSearch, MessageCircle, type LucideIcon,
} from 'lucide-react'

/**
 * Site navigation data (audit §4): Shop · Energy Tools · Solutions · Learn ·
 * About · My Energy. One source for the desktop dropdowns, the phone menu,
 * the footer and the /tools hub, so nothing gets buried in one place only.
 */
export interface EnergyLink {
  href: string
  label: string
  blurb: string
  Icon: LucideIcon
}
export interface NavGroup {
  title: string
  links: EnergyLink[]
}

/** The trip planner needs a road-routing key; until it has one it isn't offered anywhere (set in next.config). */
const TRIPS_ON = process.env.NEXT_PUBLIC_TRIP_PLANNER === '1'

export const TOOL_GROUPS: NavGroup[] = [
  {
    title: 'Electricity & appliances',
    links: [
      { href: '/my-energy', label: 'My Energy', blurb: 'Your home, appliances and saved results', Icon: Gauge },
      { href: '/bill-explainer', label: 'Bill Explainer', blurb: 'Read one JPS bill, or a whole year of them', Icon: Receipt },
      { href: '/find-my-power', label: 'Find my power', blurb: 'Which charger or power bank fits you', Icon: Search },
    ],
  },
  {
    title: 'Solar & backup',
    links: [
      { href: '/solar/design', label: 'Design your system', blurb: 'Panels, inverter and battery from your bill', Icon: Sparkles },
      { href: '/solar', label: 'Rooftop solar estimator', blurb: 'Tap your roof: panels, output, savings', Icon: Sun },
      { href: '/solar/health', label: 'Solar health check', blurb: 'Is your system producing what it should?', Icon: HeartPulse },
      { href: '/financing', label: 'Financing calculator', blurb: 'Monthly cost, fees and the true rate', Icon: Landmark },
    ],
  },
  {
    title: 'EV & transport',
    links: [
      { href: '/garage', label: 'My Garage', blurb: 'Your EV or hybrid, once, for every tool', Icon: Warehouse },
      { href: '/energy-map', label: 'Jamaica Energy Map', blurb: 'EV chargers and their status', Icon: MapPin },
      { href: '/ev-costs', label: 'EV vs petrol', blurb: 'What an electric car costs to run', Icon: Car },
      { href: '/home-charging', label: 'Charging at home', blurb: 'Wall socket or wall charger?', Icon: PlugZap },
      ...(TRIPS_ON ? [{ href: '/trip-planner', label: 'Trip planner', blurb: 'Charge stops for a drive across the island', Icon: Route }] : []),
    ],
  },
  {
    title: 'Storm preparedness',
    links: [
      { href: '/storm-ready', label: 'Storm ready', blurb: 'Active storms, checklist, backup runtime', Icon: CloudLightning },
    ],
  },
]

export const SOLUTION_GROUPS: NavGroup[] = [
  {
    title: 'Homes',
    links: [
      { href: '/energy', label: 'Solar & energy for homes', blurb: 'Solar, battery backup and EV charging', Icon: Home },
      { href: '/shop?category=stations', label: 'Backup power stations', blurb: 'Keep the essentials on in an outage', Icon: BatteryCharging },
    ],
  },
  {
    title: 'Businesses & farms',
    links: [
      { href: '/business-power-continuity', label: 'Business power continuity', blurb: 'What an outage costs, and the backup to match', Icon: ZapOff },
      { href: '/business-tools', label: 'Business & farm tools', blurb: 'Generator costs, solar water pumps', Icon: Tractor },
      { href: '/bulk-corporate', label: 'Bulk & corporate orders', blurb: 'Team kits, events and storefronts', Icon: Building2 },
    ],
  },
  {
    title: 'Installation & advice',
    links: [
      { href: '/installers', label: 'Licensed installers', blurb: 'Electricians whose licence we checked', Icon: BadgeCheck },
      { href: '/book', label: 'Book a visit', blurb: 'Site surveys and assessments', Icon: CalendarCheck },
      { href: '/services', label: 'All services', blurb: 'Warranty, repairs, delivery and more', Icon: Wrench },
    ],
  },
]

export const LEARN_GROUPS: NavGroup[] = [
  {
    title: 'Guides',
    links: [
      { href: '/guides/going-solar', label: 'Going solar, step by step', blurb: 'Survey, approvals, install, handover', Icon: FileCheck2 },
      { href: '/net-billing', label: 'Net billing guide', blurb: 'Selling solar back to JPS', Icon: BookOpen },
    ],
  },
  {
    title: 'Help',
    links: [
      { href: '/track', label: 'Track an order', blurb: 'With your order number and email', Icon: PackageSearch },
      { href: '/contact', label: 'Contact us', blurb: 'WhatsApp, phone, email', Icon: MessageCircle },
      { href: '/faq', label: 'FAQ', blurb: 'Orders, delivery, warranty and returns', Icon: HelpCircle },
      { href: '/about#roadmap', label: 'Our roadmap', blurb: 'Where Kingston Energies is going', Icon: Milestone },
    ],
  },
]

/** Kept for older imports: every energy tool, grouped. */
export const ENERGY_GROUPS = TOOL_GROUPS
export const ENERGY_HREFS = TOOL_GROUPS.flatMap((g) => g.links.map((l) => l.href))
/** Pages a menu owns, for its "you are here" mark. Links into part of another page (?, #) don't count. */
export const hrefsOf = (groups: NavGroup[]) => groups.flatMap((g) => g.links.map((l) => l.href)).filter((h) => !/[?#]/.test(h))

/** Every tool's own page, for the "pick up where you left off" row on /tools. */
export const ALL_TOOL_HREFS: string[] = [...new Set([...TOOL_GROUPS.flatMap((g) => g.links.map((l) => l.href)), '/business-tools', '/net-billing', '/guides/going-solar', '/business-power-continuity'])].filter((h) => !h.includes('#'))
