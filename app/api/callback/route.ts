import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { normalizeWhatsAppNumber, formatWhatsAppNumber } from '@/lib/whatsappInvoice'
import { logServerError } from '@/lib/clientLog'

/**
 * POST /api/callback — "call me back" when a live service (booking
 * calendar, installer directory) can't load (audit §21, KE-008/KE-009).
 * Keeps what the customer already chose (service, parish, property type,
 * preferred time) so staff don't have to ask again. Saved as a Lead, the
 * same inbox as the contact form; a phone number is enough.
 */
const schema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(40),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  context: z.enum(['booking', 'installers', 'business', 'solar', 'general']),
  service: z.string().trim().max(120).optional(),
  parish: z.string().trim().max(60).optional(),
  propertyType: z.string().trim().max(60).optional(),
  preferredTime: z.string().trim().max(60).optional(),
  contactBy: z.enum(['call', 'whatsapp', 'email']).optional(),
  note: z.string().trim().max(1000).optional(),
})

const CONTEXT_LABEL: Record<z.infer<typeof schema>['context'], string> = {
  booking: 'Visit booking (calendar unavailable)',
  installers: 'Installer enquiry',
  business: 'Business energy enquiry',
  solar: 'Solar enquiry',
  general: 'Callback request',
}

export async function POST(request: Request) {
  const rl = await rateLimit(`callback:${clientIp(request)}`, 5, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests. Please try again in a few minutes.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Please add your name and a phone number.' }, { status: 400 })
  const d = parsed.data
  const phone = normalizeWhatsAppNumber(d.phone)
  if (!phone) return NextResponse.json({ error: 'That phone number doesn’t look right — use 876 555 1234 or an international number starting with +.' }, { status: 400 })

  const lines = [
    `${CONTEXT_LABEL[d.context]} — please call back.`,
    d.service && `Service: ${d.service}`,
    d.parish && `Parish: ${d.parish}`,
    d.propertyType && `Property: ${d.propertyType}`,
    d.preferredTime && `Best time: ${d.preferredTime}`,
    d.contactBy && `Contact by: ${d.contactBy === 'whatsapp' ? 'WhatsApp' : d.contactBy}`,
    `Phone: ${formatWhatsAppNumber(phone)}`,
    d.note && `Note: ${d.note}`,
  ].filter(Boolean)

  try {
    await prisma.lead.create({
      data: {
        name: d.name,
        // Lead.email is required; a phone-only request stores it empty.
        email: d.email || '',
        phone: formatWhatsAppNumber(phone),
        message: lines.join('\n'),
        quoteShoppingFor: CONTEXT_LABEL[d.context],
        quoteInterests: d.service ? [d.service] : [],
        quoteArea: d.parish || null,
        quoteTimeframe: d.preferredTime || null,
      },
    })
  } catch (error) {
    logServerError(error, { path: '/api/callback' })
    return NextResponse.json({ error: 'We couldn’t save that. Please call or WhatsApp us instead.' }, { status: 503 })
  }
  return NextResponse.json({ ok: true })
}
