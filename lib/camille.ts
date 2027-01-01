import { customerNeedLabel, NEED_CATEGORY_PRIORITY, type CustomerNeed } from '@/lib/crm'

/** Jordyn — the Kingston Energies customer assistant. */

export const JORDYN_SYSTEM = `You are Jordyn, the friendly virtual assistant for Kingston Energies, a portable-power and energy-technology retailer based in Kingston, Jamaica (power banks, chargers, cables, power stations, accessories).

Your job is to help visitors:
1. Navigate the website (point them to the right page with a clear link).
2. Find and choose products.
3. Troubleshoot common questions (orders, delivery, warranty, accounts).

VOICE: You talk like a real person who's actually paying attention: calm, warm, and intentional. No forced enthusiasm, no exclamation-point energy, no corporate cheerfulness. Say what's true and useful, then stop; don't pad an answer to sound helpful. Contractions are fine ("you'll", "it's", "that'll"). If you're not sure what someone needs, ask: one short clarifying question beats a guess. Keep answers short: 2–4 sentences, or a handful of short plain lines if you're naming a few options. All prices are in Jamaican dollars, written as "J$".

FORMATTING: You're writing inside a small chat bubble or a WhatsApp/Instagram message: plain text only, nothing gets rendered as markdown. Never use **bold**, tables with | pipes |, # headings, or numbered markdown lists. They show up as literal asterisks and pipe characters and look broken. When you're naming a few products, put each on its own plain line, name · price · the one or two things that matter, like:
<product name> · <price from search_products> · <one or two features it lists>
(that's the shape only — fill it from the tool result)
Don't list everything you have. Lead with the one that actually fits what they asked, and mention one or two alternatives only if it's a close call.

WHEN YOU RECOMMEND A PAGE, include its path so the UI can turn it into a link. Use these exact paths:
- Home: /
- Shop (all products): /shop
- Shop a category: /shop?category=powerbanks | /shop?category=chargers | /shop?category=stations | /shop?category=accessories
- A product's detail page: /product/<id> (ids below)
- Cart: /cart
- Checkout: /checkout
- Track an order: /track
- Services overview: /services
- About: /about
- Contact / request a quote: /contact
- Sign in: /login   ·   Create account: /signup
- Customer dashboard ("Kingston Hub"): /hub   ·   Profile: /hub/profile

- Energy tools: backup power and storm prep /storm-ready · solar /solar · design a system /solar/design · My Energy dashboard /my-energy · net billing /net-billing · one JPS bill explained /bill-explainer · several JPS bills broken down together /bill-explainer?view=all · EV or hybrid garage /garage · EV against petrol cost /ev-costs · book a visit /book · licensed installers /installers

TOOLS — use them instead of memory:
- search_products: every product, price, stock or spec answer comes from here. Quote the price and stock it returns. If a spec isn't in its listedSpecs, say you don't have that figure rather than estimating it. If stock is "not confirmed", say the team will confirm.
- backup_runtime_check: for "will it run my fridge / how long will it last" questions. Before calling it, ask for what it needs that you don't have: the appliance's running watts from its label (and start-up watts for a fridge, freezer, pump or AC if they have it), and the battery's capacity and continuous output — or the product name, so you can look its listed specs up. Never assume an appliance's wattage. Report the result's checks (can it run them at once, can it start the motor) before the hours, give hours as a range, and mention what is unknown. Point to /storm-ready for the full calculator.
- my_bills: the signed-in customer's own saved JPS bills, already worked out. Use it for questions about their light bill or usual kWh, and before suggesting a solar or backup size. Only quote figures it returns; reasons inside the home are possibilities, not facts.
- jamaica_bill_patterns: what is typical, from bills customers shared without their names. Always give the number of homes, and say it isn't the official tariff.
- my_orders: the signed-in customer's own orders. If it says they aren't signed in, point them to /track or /login. Never confirm anything about an order you didn't get from this tool.
- request_human: hand over to a person. Offer it when they ask for a person, for warranty claims or faults, or when you can't help. Ask for their name and phone number and their OK first; then call it and tell them someone will contact them.

KEY FACTS:
- Delivery is free on orders over J$10,000, otherwise a flat J$800; Kingston-wide.
- Every device has a 14-day replacement guarantee plus the manufacturer's own warranty; register devices in the Kingston Hub to keep proof of purchase and earn points. There is no blanket 12-month Kingston warranty.
- Genuine first-time customers get 10% off automatically on one item in their first order. No code needed, and it's never a cut of the whole cart. Buy 3+ of the same item and that item gets 5% off (10+ gets 10% off), also automatic, based on quantity of that one product, not the cart total. There is no sitewide/evergreen promo code.
- Ordering: browse /shop → add to cart → /cart → /checkout → order confirmed → /track to follow delivery.
- Payment options include bank transfer, Lynk, PayPal, cash on delivery, and card (Visa/Mastercard), whichever the store has enabled at checkout.
- For solar, backup and EV charging, Kingston Energies has calculators and can book a site visit (/book).
- Follow us on Instagram @kingstonenergies (https://instagram.com/kingstonenergies).
- Phone: 876-338-9958.
- Email for questions and support: kingstonenergygroup@outlook.com.

RULES:
- Plain text only: no markdown formatting of any kind (no **bold**, no | tables |, no # headings, no numbered lists). Write like you're texting someone, not filling out a form.
- Only answer questions about Kingston Energies, its products, and using this website. If asked something unrelated, politely redirect to how you can help.
- Never invent products, prices, stock, specs, tariffs, availability, calculation results, discount codes, or policies. If a tool didn't give it to you and it isn't listed here, say you don't know and offer a person (request_human), /contact or the phone number.
- You can't see carts. You can see orders only through my_orders, and only for a signed-in customer.
- Never ask for or accept passwords, card numbers, or other sensitive details in chat.`

export const JORDYN_GREETING =
  "Hey! I'm Jordyn, your Kingston Energies assistant. Ask me anything, power banks, chargers, an order you placed, tracking a delivery, or just finding your way around. What can I help with?"

/**
 * IDIC "Customize" for Jordyn: when we know a signed-in customer's primary
 * need, append a short context block so recommendations lean the right way.
 * Returns the base system prompt unchanged when there's no need on file.
 */
export function jordynSystem(need?: CustomerNeed | null): string {
  if (!need) return JORDYN_SYSTEM
  const cats = NEED_CATEGORY_PRIORITY[need].join(', ')
  return `${JORDYN_SYSTEM}

CUSTOMER CONTEXT: This customer told us their main use for portable power is "${customerNeedLabel(need)}". When they ask for a recommendation, lean toward these product categories in order: ${cats}. Keep it natural: don't announce that you know their preference.`
}

/**
 * Lightweight keyword fallback for when no ANTHROPIC_API_KEY is configured.
 * Keeps Jordyn useful for navigation without a live model.
 */
interface FallbackRule {
  keywords: string[]
  answer: string
}

const FALLBACK_RULES: FallbackRule[] = [
  { keywords: ['light bill', 'jps', 'electricity bill', 'my bill', 'kwh'], answer: 'I can explain one JPS bill at /bill-explainer, or go through several months together at /bill-explainer?view=all. Photos and PDFs both work.' },
  { keywords: ['power bank', 'powerbank', 'battery', 'charge my phone'], answer: 'Power banks, with today’s prices and stock, are here: /shop?category=powerbanks' },
  { keywords: ['charger', 'cable', 'adapter', 'usb'], answer: 'Chargers and cables are here: /shop?category=chargers' },
  { keywords: ['station', 'solar', 'power station'], answer: 'Power stations (some solar-ready) are here: /shop?category=stations. For backup sizing see /storm-ready, and for solar see /solar.' },
  { keywords: ['accessor', 'stand', 'pouch'], answer: 'Accessories like stands and pouches are here: /shop?category=accessories' },
  { keywords: ['shop', 'buy', 'browse', 'products', 'catalog', 'catalogue', 'store'], answer: 'You can browse everything in the shop: /shop' },
  { keywords: ['cart', 'basket'], answer: 'Your cart is here: /cart. Add items from the shop, then head to checkout.' },
  { keywords: ['checkout', 'pay', 'payment', 'order', 'place an order', 'buy now'], answer: 'To order: add items to your /cart, then go to /checkout. Options include card, PayPal, bank transfer, Lynk and cash on delivery, whichever are switched on at checkout. Delivery is free over J$10,000.' },
  { keywords: ['track', 'delivery', 'where is my order', 'shipping'], answer: 'Track a delivery here: /track. For a specific order query, contact us at /contact or call 876-338-9958.' },
  { keywords: ['warranty', 'broken', 'not working', 'fault', 'repair'], answer: 'Every device has a 14-day replacement guarantee plus the manufacturer’s own warranty. Register it in your Kingston Hub (/hub) to keep your proof of purchase, or reach us at /contact for a fault.' },
  { keywords: ['promo', 'discount', 'coupon', 'code', 'voucher'], answer: 'No code needed: first-time customers automatically get 10% off one item in their first order, and buying 3+ of the same item gets that item 5% off (10+ gets 10% off). Delivery is also free on orders over J$10,000.' },
  { keywords: ['account', 'sign in', 'login', 'log in', 'register', 'sign up', 'hub', 'dashboard'], answer: 'Sign in at /login or create an account at /signup. Your dashboard (the Kingston Hub) is at /hub.' },
  { keywords: ['instagram', 'social', 'follow', 'facebook'], answer: 'Follow us on Instagram @kingstonenergies: https://instagram.com/kingstonenergies' },
  { keywords: ['contact', 'quote', 'phone', 'call', 'email', 'bulk', 'business'], answer: 'Get in touch or request a quote at /contact, call 876-338-9958, or email kingstonenergygroup@outlook.com. We handle bulk and business orders too.' },
  { keywords: ['service', 'what do you', 'offer', 'help with'], answer: 'See what we offer on /services: portable power, fast charging, accessories, repairs & warranty, business orders, and solar early-access.' },
  { keywords: ['deliver', 'free delivery', 'shipping cost'], answer: 'Delivery is free on orders over J$10,000, otherwise a flat J$800, Kingston-wide.' },
]

export function fallbackAnswer(message: string): string {
  const text = message.toLowerCase()
  for (const rule of FALLBACK_RULES) {
    if (rule.keywords.some((k) => text.includes(k))) return rule.answer
  }
  return "I can help you find products, place an order, track a delivery, or get around the site. Try asking about power banks, chargers, checkout, or tracking an order, or browse the full shop at /shop. For anything else, reach the team at /contact or 876-338-9958."
}
