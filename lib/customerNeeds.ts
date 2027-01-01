import { BatteryCharging, Receipt, PlugZap, Sun, CloudLightning, Car, Building2, MessageCircle, type LucideIcon } from 'lucide-react'

/**
 * "What can we help you with today?" (audit §3.2) — the customer's problem,
 * in their words, and where it leads. Used on the homepage and /tools.
 */
export const NEEDS: { label: string; href: string; Icon: LucideIcon; blurb: string }[] = [
  { label: 'Keep my devices charged', href: '/find-my-power', Icon: BatteryCharging, blurb: 'A few questions → the power bank or charger that fits' },
  { label: 'Reduce my electricity bill', href: '/bill-explainer', Icon: Receipt, blurb: 'See where your JPS bill’s money goes' },
  { label: 'Find backup power', href: '/my-energy?goal=outage', Icon: PlugZap, blurb: 'How long a battery would run what matters' },
  { label: 'Explore solar installation', href: '/solar/design', Icon: Sun, blurb: 'Panels, inverter and battery from your bill' },
  { label: 'Prepare for a hurricane', href: '/storm-ready', Icon: CloudLightning, blurb: 'Active storms, checklist and backup runtime' },
  { label: 'Buy or run an EV', href: '/ev-costs', Icon: Car, blurb: 'Running costs, home charging and chargers' },
  { label: 'Power my business', href: '/business-power-continuity', Icon: Building2, blurb: 'What an outage costs you, and the fix' },
  { label: 'Speak with someone', href: '/contact', Icon: MessageCircle, blurb: 'Call, WhatsApp or send us a note' },
]
