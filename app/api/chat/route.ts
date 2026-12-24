import { NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { getServerSession } from 'next-auth'
import { jordynSystem, fallbackAnswer } from '@/lib/camille'
import { authOptions } from '@/lib/authOptions'
import { prisma } from '@/lib/prisma'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import type { CustomerNeed } from '@/lib/crm'
import { ASSISTANT_TOOLS, runAssistantTool } from '@/lib/assistant/tools.server'

// Haiku 4.5 — fast and cost-appropriate for a high-traffic public support widget.
// (Swap to claude-opus-4-8 here if you want maximum answer quality over cost.)
const JORDYN_MODEL = 'claude-haiku-4-5'

const MAX_MESSAGE_CHARS = 1500
const MAX_HISTORY = 12

// Per-IP throttle: 15 messages/minute is generous for a real user, cheap insurance against abuse.
const RATE_MAX = 15
const RATE_WINDOW_MS = 60_000
// Tool rounds per reply (search → check → answer is three); stops a runaway loop.
const MAX_TOOL_ROUNDS = 5

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(MAX_MESSAGE_CHARS),
      })
    )
    .min(1)
    .max(MAX_HISTORY),
})

export async function POST(request: Request) {
  const rl = await rateLimit(`chat:${clientIp(request)}`, RATE_MAX, RATE_WINDOW_MS)
  if (!rl.ok) {
    return new Response(
      "You're sending messages a little fast. Give me a few seconds and try again.",
      { status: 429, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': String(rl.retryAfter) } }
    )
  }

  const parsed = bodySchema.safeParse(await request.json())
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid message.' }, { status: 400 })
  }

  const { messages } = parsed.data
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''

  const apiKey = process.env.ANTHROPIC_API_KEY

  // No key configured → serve the built-in navigation fallback (plain text stream).
  if (!apiKey) {
    return textStream(fallbackAnswer(lastUser))
  }

  // IDIC "Customize": if a signed-in customer has a stated need, tailor Jordyn's
  // recommendations to it. Best-effort — never block the chat on this lookup.
  let need: CustomerNeed | null = null
  let userId: string | null = null
  try {
    const session = await getServerSession(authOptions)
    if (session?.user?.id) {
      userId = session.user.id
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { primaryNeed: true },
      })
      need = (user?.primaryNeed as CustomerNeed | null) ?? null
    }
  } catch {
    // ignore — fall back to the generic assistant
  }

  const client = new Anthropic({ apiKey })
  const encoder = new TextEncoder()
  const convo: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }))

  // Manual tool loop (audit §22): text streams to the visitor as it's written;
  // tool calls run server-side with the visitor's own session, then the loop continues.
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      let wrote = false
      const write = (t: string) => {
        wrote = true
        controller.enqueue(encoder.encode(t))
      }
      try {
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          const stream = client.messages.stream({
            model: JORDYN_MODEL,
            max_tokens: 1024,
            system: jordynSystem(need),
            tools: ASSISTANT_TOOLS,
            // Last round: answer with what we have rather than call more tools.
            ...(round === MAX_TOOL_ROUNDS ? { tool_choice: { type: 'none' as const } } : {}),
            messages: convo,
          })
          stream.on('text', write)
          const msg = await stream.finalMessage()
          if (msg.stop_reason !== 'tool_use') break
          const calls = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
          // A gap between "let me check" and the answer reads better on its own line.
          if (wrote) write('\n\n')
          const results = await Promise.all(
            calls.map(async (c): Promise<Anthropic.ToolResultBlockParam> => {
              const r = await runAssistantTool(c.name, c.input, { userId })
              return { type: 'tool_result', tool_use_id: c.id, content: r.content, ...(r.isError ? { is_error: true } : {}) }
            }),
          )
          convo.push({ role: 'assistant', content: msg.content }, { role: 'user', content: results })
        }
        controller.close()
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) console.error('[jordyn] rate limited')
        else if (err instanceof Anthropic.APIError) console.error(`[jordyn] API error ${err.status}:`, err.message)
        else console.error('[jordyn] stream error', err)
        // Surface a graceful message rather than a broken stream.
        write(wrote ? '\n\nSorry, I lost my train of thought there. You can reach the team at /contact or 876-338-9958.' : fallbackAnswer(lastUser))
        controller.close()
      }
    },
  })

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function textStream(text: string): Response {
  const encoder = new TextEncoder()
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(text))
      controller.close()
    },
  })
  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
