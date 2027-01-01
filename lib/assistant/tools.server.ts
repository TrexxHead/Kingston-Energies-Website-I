import type Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getShopProducts } from '@/lib/products'
import { fmt } from '@/lib/catalog'
import { runtimeCheck } from './runtimeCheck'
import { analyseBills } from '@/lib/energy/engine/billHistory'
import { toBillInput } from '@/lib/bills/savedBill'
import { billFacts } from '@/lib/bills/breakdown'
import { listBills } from '@/lib/bills/billStore.server'
import { billPatterns } from '@/lib/bills/learning.server'
import { MIN_HOUSEHOLDS } from '@/lib/bills/learning'

/**
 * Jordyn's tools (audit §22.1–22.4). Each reads the same service the site
 * uses — the live shop list, the energy engine, the customer's own orders,
 * the lead inbox — so the assistant quotes what the site would show and
 * says so when something isn't known.
 */

export const ASSISTANT_TOOLS: Anthropic.Tool[] = [
  {
    name: 'my_bills',
    description:
      'The signed-in customer’s own saved JPS bills, already worked out: totals, use per day month by month, what changed and why (use, price, days), unusual months, gaps. Use it for any question about their light bill, their usual monthly kWh, or before sizing solar or backup for them. If they have none saved, point them to /bill-explainer?view=all, where they can add several at once.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'jamaica_bill_patterns',
    description:
      'Typical daily electricity use and price per kWh from bills other customers shared without their names. Use it when someone asks whether their use or price is normal. Always say how many homes it is based on and that it is not a survey. It is not the official JPS tariff.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'search_products',
    description:
      'Search the live shop for products by words (name, type, use) and/or category. Returns current price, whether it is in stock (or that stock is not confirmed), the listed specs and the product page path. Use this for every price, availability or spec question; never quote those from memory.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to match, e.g. "20000mAh", "power station", "usb-c cable".' },
        category: { type: 'string', enum: ['powerbanks', 'chargers', 'stations', 'accessories', 'components'] },
      },
      required: [],
    },
  },
  {
    name: 'backup_runtime_check',
    description:
      'Check whether a battery or power station can run given appliances, and roughly for how long, using the site’s backup calculator engine. Only pass figures the customer gave you or that search_products listed for the product; leave anything unknown out and the tool returns what to ask for. Appliance watts come from the appliance label; startupWatts matters for fridges, freezers, pumps and AC units.',
    input_schema: {
      type: 'object',
      properties: {
        capacityWh: { type: 'number', description: 'Battery capacity in Wh as stated.' },
        capacityBasis: { type: 'string', enum: ['nominal', 'usable_dc', 'delivered_ac_measured'], description: 'nominal if it is just the rating on the box (default).' },
        capacitySource: { type: 'string', enum: ['customer', 'product_listing'] },
        continuousWatts: { type: 'number', description: 'Continuous AC output rating in W.' },
        surgeWatts: { type: 'number', description: 'Surge/peak output rating in W.' },
        outputPath: { type: 'string', enum: ['ac', 'dc'] },
        appliances: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              watts: { type: 'number', description: 'Running watts from the label.' },
              startupWatts: { type: 'number', description: 'Start-up watts for motor appliances, if known.' },
              hoursRunning: { type: 'number', description: 'Hours a day it actually runs (e.g. a fridge compressor ~8–12), if known.' },
            },
            required: ['name'],
          },
        },
      },
      required: ['appliances'],
    },
  },
  {
    name: 'my_orders',
    description:
      'Look up the signed-in customer’s own orders (status, date, total, delivery estimate). Pass an order number to get one order. Works only when the customer is signed in; otherwise it says so and you should point them to /track or /login.',
    input_schema: { type: 'object', properties: { orderNo: { type: 'string' } }, required: [] },
  },
  {
    name: 'request_human',
    description:
      'Hand the conversation to a person: saves a callback request for the team. Use only after the customer has asked for a person (or you can’t help) AND has given their name and a phone number and agreed to be contacted. Summarise what they need in one or two sentences.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        phone: { type: 'string' },
        topic: { type: 'string', enum: ['order', 'warranty', 'product_advice', 'solar_or_backup', 'other'] },
        summary: { type: 'string' },
      },
      required: ['name', 'phone', 'topic', 'summary'],
    },
  },
]

const searchInput = z.object({ query: z.string().max(120).optional(), category: z.enum(['powerbanks', 'chargers', 'stations', 'accessories', 'components']).optional() })
const runtimeInput = z.object({
  capacityWh: z.number().positive().max(1_000_000).optional(),
  capacityBasis: z.enum(['nominal', 'usable_dc', 'delivered_ac_measured']).optional(),
  capacitySource: z.enum(['customer', 'product_listing']).optional(),
  continuousWatts: z.number().positive().max(100_000).optional(),
  surgeWatts: z.number().positive().max(200_000).optional(),
  outputPath: z.enum(['ac', 'dc']).optional(),
  appliances: z.array(z.object({ name: z.string().max(80), watts: z.number().positive().max(50_000).optional(), startupWatts: z.number().positive().max(200_000).optional(), hoursRunning: z.number().min(0).max(24).optional() })).max(20),
})
const ordersInput = z.object({ orderNo: z.string().max(40).optional() })
const humanInput = z.object({ name: z.string().trim().min(2).max(120), phone: z.string().trim().min(7).max(40), topic: z.enum(['order', 'warranty', 'product_advice', 'solar_or_backup', 'other']), summary: z.string().trim().min(3).max(800) })

export interface ToolContext {
  userId: string | null
}

const STATUS_WORD: Record<string, string> = { PENDING: 'received, not yet packed', PACKED: 'packed', OUT: 'out for delivery', DONE: 'delivered', CANCELLED: 'cancelled' }

/** Run one tool call. Returns JSON text for the tool_result and whether it failed. */
export async function runAssistantTool(name: string, raw: unknown, ctx: ToolContext): Promise<{ content: string; isError?: boolean }> {
  const out = (v: unknown) => ({ content: JSON.stringify(v) })
  const bad = (msg: string) => ({ content: msg, isError: true })
  try {
    if (name === 'search_products') {
      const p = searchInput.safeParse(raw)
      if (!p.success) return bad('Invalid search input.')
      const words = (p.data.query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
      const all = await getShopProducts()
      const scored = all
        .filter((x) => !p.data.category || x.cat === p.data.category)
        .map((x) => {
          const hay = [x.name, x.spec, x.brand, x.shortDescription, ...(x.tags ?? []), ...(x.specs ?? []).map((s) => `${s.label} ${s.value}`)].join(' ').toLowerCase()
          return { x, score: words.filter((w) => hay.includes(w)).length }
        })
        .filter((h) => words.length === 0 || h.score > 0)
        .sort((a, b) => b.score - a.score)
      // Keep the closest matches: a product matching one loose word ("power") shouldn't sit beside ones matching all of them.
      const best = scored[0]?.score ?? 0
      const hits = scored.filter((h) => words.length === 0 || h.score >= (best >= 2 ? Math.max(2, best - 1) : 1)).slice(0, 6)
      return out({
        results: hits.map(({ x }) => ({
          name: x.name,
          price: fmt(x.price),
          ...(x.listPrice ? { wasPrice: fmt(x.listPrice) } : {}),
          stock: x.stock == null ? 'not confirmed — say we will check' : x.inStock ? 'in stock' : 'out of stock (offer the back-in-stock alert on the product page)',
          summary: x.spec,
          listedSpecs: (x.specs ?? []).slice(0, 12),
          page: `/product/${x.id}`,
        })),
        note: hits.length ? 'Live shop data. Specs not listed here are unknown — don’t fill them in.' : 'No matching products in the shop right now.',
      })
    }
    if (name === 'backup_runtime_check') {
      const p = runtimeInput.safeParse(raw)
      if (!p.success) return bad('Invalid runtime input.')
      return out({ ...runtimeCheck(p.data), engine: 'Kingston Energies backup calculator engine', fullCalculator: '/storm-ready' })
    }
    if (name === 'my_bills') {
      if (!ctx.userId) return out({ signedIn: false, message: 'Not signed in. They can sign in at /login, or read bills without an account at /bill-explainer?view=all.' })
      const bills = await listBills(ctx.userId)
      if (!bills.length) return out({ signedIn: true, bills: 0, message: 'No bills saved. They can add several at once at /bill-explainer?view=all.' })
      const a = analyseBills(bills.slice(-36).map(toBillInput))
      if (!a.ok) return out({ signedIn: true, message: a.message })
      return out({ signedIn: true, ...billFacts(a.value, await billPatterns()), note: 'Quote these figures only. Causes inside the home are possibilities.' })
    }
    if (name === 'jamaica_bill_patterns') {
      const p = await billPatterns()
      if (!p.all) return out({ available: false, message: `Fewer than ${MIN_HOUSEHOLDS} homes have shared bills so far, so there is no typical figure yet. Say so.` })
      return out({ available: true, ...p, note: 'Middle values from people who chose to share; not a survey and not the official tariff.' })
    }
    if (name === 'my_orders') {
      if (!ctx.userId) return out({ signedIn: false, message: 'Customer is not signed in. Point them to /track (order number + contact) or /login.' })
      const p = ordersInput.safeParse(raw)
      if (!p.success) return bad('Invalid order input.')
      const orders = await prisma.order.findMany({
        where: { userId: ctx.userId, ...(p.data.orderNo ? { orderNo: p.data.orderNo.trim().toUpperCase() } : {}) },
        select: { orderNo: true, status: true, createdAt: true, total: true, paid: true, estimatedDelivery: true, delayed: true, delayReason: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
      })
      return out({
        signedIn: true,
        orders: orders.map((o) => ({
          orderNo: o.orderNo,
          status: STATUS_WORD[o.status] ?? o.status,
          placed: o.createdAt.toISOString().slice(0, 10),
          total: fmt(o.total),
          paid: o.paid,
          estimatedDelivery: o.estimatedDelivery ? o.estimatedDelivery.toISOString().slice(0, 10) : 'not set yet',
          ...(o.delayed ? { delayed: o.delayReason || 'delayed' } : {}),
          trackPage: '/track',
        })),
        note: orders.length ? undefined : p.data.orderNo ? 'No order with that number on this account.' : 'No orders on this account.',
      })
    }
    if (name === 'request_human') {
      const p = humanInput.safeParse(raw)
      if (!p.success) return bad('Need a name, a phone number and a short summary.')
      const d = p.data
      await prisma.lead.create({
        data: {
          name: d.name,
          email: '',
          phone: d.phone,
          message: `From the website assistant (Jordyn) — please contact.\nTopic: ${d.topic}\n${d.summary}`,
          quoteShoppingFor: 'Assistant handover',
          quoteInterests: [d.topic],
        },
      })
      return out({ saved: true, message: 'Callback saved for the team. Tell the customer someone will contact them, and they can also call 876-338-9958 or WhatsApp us.' })
    }
    return bad(`Unknown tool ${name}.`)
  } catch (e) {
    console.error(`[jordyn] tool ${name} failed:`, e)
    return bad('That lookup failed on our side. Say so plainly and offer /contact or 876-338-9958.')
  }
}
