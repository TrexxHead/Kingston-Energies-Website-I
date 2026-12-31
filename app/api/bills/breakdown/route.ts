import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { analyseBills } from '@/lib/energy/engine/billHistory'
import { billFigures, learnContext, MAX_BILLS, toBillInput } from '@/lib/bills/savedBill'
import { billFacts, BREAKDOWN_SYSTEM, plainBreakdown } from '@/lib/bills/breakdown'
import { billPatterns } from '@/lib/bills/learning.server'

/**
 * POST /api/bills/breakdown — Jordyn explains a set of bills, or answers a
 * question about them, as a plain-text stream. The figures are worked out
 * here from the bills (never taken from the page), and she may only use
 * those. Nothing is stored. Without an assistant key, the same breakdown is
 * written by rule.
 */
export const maxDuration = 60

const MODEL = 'claude-opus-5-6'
const turn = z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(6000) })
const body = z.object({
  bills: z.array(billFigures).min(1).max(MAX_BILLS),
  context: learnContext.default({}),
  question: z.string().trim().min(2).max(500).optional(),
  history: z.array(turn).max(8).default([]),
})

const headers = (by: 'jordyn' | 'rules') => ({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Written-By': by })

export async function POST(request: Request) {
  const rl = await rateLimit(`bill-breakdown:${clientIp(request)}`, 20, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'That’s a lot of questions in a row. Give me a few minutes.' }, { status: 429 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Those bills couldn’t be read.' }, { status: 400 })
  const { bills, context, question, history } = parsed.data
  const a = analyseBills(bills.map(toBillInput))
  if (!a.ok) return NextResponse.json({ error: a.message }, { status: 400 })

  const rules = plainBreakdown(a.value).join('\n\n')
  const offline = question ? 'I can’t answer questions right now, but your figures above are complete. For help from a person, use /contact or call 876-338-9958.' : rules
  const apiKey = process.env.ANTHROPIC_API_KEY
  const daily = apiKey ? await rateLimit('bill-breakdown:global', Number(process.env.BILL_BREAKDOWN_DAILY_CAP) || 500, 86_400_000) : null
  if (!apiKey || !daily?.ok) return new Response(offline, { headers: headers('rules') })

  const facts = billFacts(a.value, await billPatterns(), context)
  const ask = question ?? 'Give me the breakdown of my bills in about 150 to 220 words.'
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let wrote = false
      try {
        const run = new Anthropic({ apiKey }).beta.messages.stream(
          {
            model: MODEL,
            max_tokens: 6000,
            betas: ['server-side-fallback-2026-06-01'],
            fallbacks: [{ model: 'claude-opus-4-8' }],
            output_config: { effort: 'low' },
            system: BREAKDOWN_SYSTEM,
            messages: [
              { role: 'user', content: `FACTS\n${JSON.stringify(facts)}` },
              { role: 'assistant', content: 'I’ve read the bills. What would you like to know?' },
              ...history,
              { role: 'user', content: ask },
            ],
          },
          { signal: request.signal },
        )
        run.on('text', (t) => {
          wrote = true
          controller.enqueue(encoder.encode(t))
        })
        const msg = await run.finalMessage()
        if (!wrote || msg.stop_reason === 'refusal') controller.enqueue(encoder.encode((wrote ? '\n\n' : '') + offline))
      } catch (e) {
        if (request.signal.aborted) return
        logServerError(e instanceof Anthropic.APIError ? new Error(`Anthropic ${e.status}`) : e, { path: '/api/bills/breakdown' })
        controller.enqueue(encoder.encode(wrote ? '\n\nSorry, I lost my place there. Your figures above are complete.' : offline))
      }
      controller.close()
    },
  })
  return new Response(stream, { headers: headers('jordyn') })
}
