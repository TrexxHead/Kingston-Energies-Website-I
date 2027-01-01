import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { rateLimit, clientIp } from '@/lib/rateLimit'
import { availability, rescheduleBooking, BookingUnavailable } from '@/lib/bookings/store.server'
import { WINDOWS, type BookingWindow } from '@/lib/bookings/config'
import { MANAGE_TOKEN_RE, manageBlock, BLOCK_TEXT, bookingIcs } from '@/lib/bookings/manage'
import { sendBookingChangeEmails } from '@/lib/email'
import { logActivity } from '@/lib/activityLog'

/**
 * Customer self-service for one booking, addressed by its private link
 * token (audit §21.4). GET → the booking, whether it can still be changed
 * and the open windows; ?format=ics → a calendar file with reminders.
 * PATCH → reschedule or cancel.
 */

const SELECT = { id: true, bookingNo: true, serviceName: true, date: true, window: true, status: true, customerName: true, email: true, phone: true, address: true, depositAmount: true, depositStatus: true, manageToken: true } as const

async function find(token: string) {
  if (!MANAGE_TOKEN_RE.test(token)) return null
  return prisma.serviceBooking.findUnique({ where: { manageToken: token }, select: SELECT })
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(`booking-manage:${clientIp(request)}`, 60, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests — try again later.' }, { status: 429 })
  const { token } = await params
  const b = await find(token)
  if (!b) return NextResponse.json({ error: 'We can’t find that booking link.' }, { status: 404 })
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin
  if (new URL(request.url).searchParams.get('format') === 'ics') {
    return new NextResponse(bookingIcs({ ...b, window: b.window as BookingWindow }, `${site}/book/manage/${token}`), {
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="kingston-energies-${b.bookingNo}.ics"`, 'Cache-Control': 'no-store' },
    })
  }
  const block = manageBlock(b)
  const { cfg, days } = block ? { cfg: null, days: [] } : await availability()
  return NextResponse.json(
    {
      booking: { bookingNo: b.bookingNo, serviceName: b.serviceName, date: b.date, window: b.window, status: b.status, depositAmount: b.depositAmount, depositStatus: b.depositStatus },
      block,
      blockText: block ? BLOCK_TEXT[block] : null,
      days,
      depositTerms: cfg?.depositTerms ?? '',
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reschedule'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), window: z.enum(WINDOWS) }),
  z.object({ action: z.literal('cancel'), reason: z.string().trim().max(500).optional() }),
])

export async function PATCH(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(`booking-manage-write:${clientIp(request)}`, 10, 10 * 60_000)
  if (!rl.ok) return NextResponse.json({ error: 'Too many changes — try again later.' }, { status: 429 })
  const { token } = await params
  const b = await find(token)
  if (!b) return NextResponse.json({ error: 'We can’t find that booking link.' }, { status: 404 })
  const block = manageBlock(b)
  if (block) return NextResponse.json({ error: BLOCK_TEXT[block] }, { status: 409 })
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Please check your choice.' }, { status: 400 })
  const d = parsed.data

  if (d.action === 'reschedule') {
    if (d.date === b.date && d.window === b.window) return NextResponse.json({ error: 'That’s the time you already have.' }, { status: 400 })
    try {
      const moved = await rescheduleBooking(b.id, d.date, d.window)
      logActivity({ label: 'Booking moved by customer', detail: `${b.bookingNo}: ${b.date} ${b.window} → ${moved.date} ${moved.window}`, entity: 'ServiceBooking', entityId: b.id })
      void sendBookingChangeEmails(moved, { kind: 'rescheduled', from: { date: b.date, window: b.window } })
      return NextResponse.json({ booking: { bookingNo: moved.bookingNo, date: moved.date, window: moved.window, status: moved.status } })
    } catch (e) {
      if (e instanceof BookingUnavailable) return NextResponse.json({ error: e.message }, { status: 409 })
      console.error('[bookings] reschedule failed:', e)
      return NextResponse.json({ error: 'We couldn’t move the booking just now.' }, { status: 500 })
    }
  }

  const cancelled = await prisma.serviceBooking.update({ where: { id: b.id }, data: { status: 'cancelled', cancelledBy: 'customer', cancelReason: d.reason || null } })
  logActivity({ label: 'Booking cancelled by customer', detail: `${b.bookingNo}${d.reason ? `: ${d.reason}` : ''}`, entity: 'ServiceBooking', entityId: b.id })
  void sendBookingChangeEmails(cancelled, { kind: 'cancelled', reason: d.reason || null })
  return NextResponse.json({ booking: { bookingNo: cancelled.bookingNo, date: cancelled.date, window: cancelled.window, status: cancelled.status }, depositNote: b.depositStatus === 'paid' ? 'Your deposit was paid. We’ll contact you about it under the deposit terms you agreed to.' : null })
}
