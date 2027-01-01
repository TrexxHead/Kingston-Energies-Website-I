import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { tomorrowIn } from '@/lib/bookings/manage'
import { WINDOW_LABEL, type BookingWindow } from '@/lib/bookings/config'
import { sendBookingReminderEmail } from '@/lib/email'
import { sendWhatsAppTemplate } from '@/lib/whatsapp'

/**
 * Daily (Vercel Cron, see vercel.json; same CRON_SECRET auth as the other
 * cron routes): day-before reminders for visits tomorrow (audit §21.4).
 * E-mail when the customer gave one; WhatsApp only with their opt-in and an
 * approved reminder template (WHATSAPP_TEMPLATE_BOOKING_REMINDER). Each
 * booking is reminded once; moving it clears the stamp.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ ok: false, error: 'CRON_SECRET not configured' }, { status: 500 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const date = tomorrowIn()
  const due = await prisma.serviceBooking.findMany({
    where: { date, status: { in: ['requested', 'confirmed'] }, reminderSentAt: null },
    select: { id: true, bookingNo: true, serviceName: true, date: true, window: true, customerName: true, email: true, phone: true, whatsappOptIn: true, manageToken: true },
    take: 200,
  })
  let emailed = 0
  let whatsapped = 0
  for (const b of due) {
    const [mail, wa] = await Promise.all([
      sendBookingReminderEmail(b),
      sendWhatsAppTemplate({
        to: b.phone,
        template: process.env.WHATSAPP_TEMPLATE_BOOKING_REMINDER,
        consent: b.whatsappOptIn,
        // Approved template, e.g. "Hi {{1}}, a reminder: your {{2}} visit is tomorrow, {{3}} (ref {{4}})."
        bodyParams: [b.customerName, b.serviceName, WINDOW_LABEL[b.window as BookingWindow]?.toLowerCase() ?? b.window, b.bookingNo],
      }),
    ])
    if (mail) emailed++
    if (wa.sent) whatsapped++
    // Stamp only when something actually went out, so a later-configured channel can still remind.
    if (mail || wa.sent) await prisma.serviceBooking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } })
  }
  return NextResponse.json({ ok: true, date, due: due.length, emailed, whatsapped })
}
