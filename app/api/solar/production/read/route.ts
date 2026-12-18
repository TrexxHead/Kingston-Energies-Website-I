import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { PRODUCTION_READING_PROMPT, productionReadingSchema } from '@/lib/solar/productionReading'

/**
 * POST /api/solar/production/read — read daily solar production from a
 * screenshot of an inverter app (audit §12.3), the same way bills are read.
 * The image goes to Anthropic to be read and is not stored or logged here.
 */

export const maxDuration = 60

const MODEL = 'claude-opus-5-5'
const MAX_BASE64 = 4_300_000
const DAILY_CAP = Number(process.env.PRODUCTION_READ_DAILY_CAP) || 200

const body = z.object({
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z.string().min(100).max(MAX_BASE64).regex(/^[A-Za-z0-9+/=]+$/),
})

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'Reading screenshots isn’t switched on yet — import the app’s CSV or type the days in.' }, { status: 503 })
  const ip = await rateLimit(`production-read:${clientIp(request)}`, 6, 10 * 60_000)
  if (!ip.ok) return NextResponse.json({ error: 'You’ve read several screenshots in a row — please wait a few minutes.' }, { status: 429 })
  const day = await rateLimit('production-read:global', DAILY_CAP, 86_400_000)
  if (!day.ok) return NextResponse.json({ error: 'Screenshot reading is busy today — import the CSV or type the days in.' }, { status: 429 })
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Send a screenshot (JPEG, PNG or WebP) under 3 MB.' }, { status: 400 })
  const { mediaType, data } = parsed.data
  try {
    const client = new Anthropic({ apiKey })
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-06-01'],
      fallbacks: [{ model: 'claude-opus-4-8' }],
      output_config: { effort: 'medium', format: betaZodOutputFormat(productionReadingSchema) },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mediaType, data } }, { type: 'text', text: PRODUCTION_READING_PROMPT }] }],
    })
    if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens' || !response.parsed_output) return NextResponse.json({ error: 'That screenshot couldn’t be read clearly. Try one showing the daily production chart or table.' }, { status: 422 })
    const reading = response.parsed_output
    if (!reading.isProductionScreen) return NextResponse.json({ error: 'That doesn’t look like a solar production screen.' }, { status: 422 })
    if (reading.granularity !== 'daily') return NextResponse.json({ error: 'That screen shows monthly or other totals — open the daily view (one bar per day) and try again.' }, { status: 422 })
    return NextResponse.json({ reading }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return NextResponse.json({ error: 'Screenshot reading is busy right now — try again in a minute.' }, { status: 429 })
    if (err instanceof Anthropic.BadRequestError) return NextResponse.json({ error: 'That image couldn’t be read — try a PNG or JPEG screenshot.' }, { status: 422 })
    logServerError(err instanceof Anthropic.APIError ? new Error(`Anthropic ${err.status}`) : err, { path: '/api/solar/production/read' })
    return NextResponse.json({ error: 'Screenshot reading isn’t available right now — import the CSV or type the days in.' }, { status: 502 })
  }
}
