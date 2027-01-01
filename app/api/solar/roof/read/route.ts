import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { logServerError } from '@/lib/clientLog'
import { cleanRoofReading, ROOF_READING_PROMPT, roofReadingSchema } from '@/lib/solar/roofReading'

/**
 * POST /api/solar/roof/read — find the separate roofs in a customer's OWN
 * overhead photo, as outlines they then check and correct. Never used on
 * Apple's or Google's imagery: their terms don't allow it, and a screenshot
 * of a map is turned away. The photo goes to Anthropic to be read and is not
 * stored or logged here.
 */
export const maxDuration = 60

const MODEL = 'claude-opus-5-6'
const MAX_BASE64 = 4_300_000
const DAILY_CAP = Number(process.env.ROOF_READ_DAILY_CAP) || 100
const body = z.object({ mediaType: z.literal('image/jpeg'), data: z.string().min(100).max(MAX_BASE64).regex(/^[A-Za-z0-9+/=]+$/) })
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return fail('Finding roofs in a photo isn’t switched on yet. Draw them on your photo instead.', 503)
  const ip = await rateLimit(`roof-read:${clientIp(request)}`, 12, 10 * 60_000)
  if (!ip.ok) return fail('That’s several photos in a row. Wait a few minutes, or draw the roof on your photo.', 429)
  const day = await rateLimit('roof-read:global', DAILY_CAP, 86_400_000)
  if (!day.ok) return fail('This is busy today. Draw the roof on your photo instead.', 429)
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return fail('That photo couldn’t be sent. Try a JPEG or PNG.', 400)

  try {
    const response = await new Anthropic({ apiKey }).beta.messages.parse({
      model: MODEL,
      max_tokens: 12000,
      betas: ['server-side-fallback-2026-06-01'],
      fallbacks: [{ model: 'claude-opus-4-8' }],
      output_config: { effort: 'medium', format: betaZodOutputFormat(roofReadingSchema) },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: parsed.data.data } }, { type: 'text', text: ROOF_READING_PROMPT }] }],
    })
    const r = response.parsed_output
    if (response.stop_reason !== 'end_turn' || !r) return fail('We couldn’t make out the roofs. Draw them on your photo instead.', 422)
    if (r.picture === 'map_or_satellite_screenshot') return fail('That looks like a map or satellite screenshot, which we aren’t allowed to read. Use a photo you took, or draw on the satellite view.', 422)
    if (r.picture === 'taken_from_an_angle') return fail('That photo looks from the side. One taken straight down works. You can still draw on it.', 422)
    const reading = cleanRoofReading(r)
    if (r.picture === 'not_a_roof' || !reading.parts.length) return fail('We couldn’t find a roof in that photo. Draw it on the photo instead.', 422)
    return NextResponse.json({ reading }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return fail('This is busy right now. Try again in a minute.', 429)
    if (err instanceof Anthropic.BadRequestError) return fail('That photo couldn’t be read. Draw the roof on it instead.', 422)
    // Log the failure, never the photo.
    logServerError(err instanceof Anthropic.APIError ? new Error(`Anthropic ${err.status}`) : err, { path: '/api/solar/roof/read' })
    return fail('This isn’t available right now. Draw the roof on your photo instead.', 502)
  }
}
