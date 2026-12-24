import { randomBytes } from 'crypto'
import { jamaicaToday, WINDOW_LABEL, type BookingWindow } from './config'

/**
 * Customer self-service for a booking (audit §21.4): a private link lets
 * the customer move or cancel a visit and add it to their calendar with
 * reminders. Changes close the day before the visit, so staff aren't
 * surprised on the morning — after that the page says to call.
 */

/** Unguessable link token (24 random bytes, URL-safe). */
export function newManageToken(): string {
  return randomBytes(24).toString('base64url')
}

export const MANAGE_TOKEN_RE = /^[A-Za-z0-9_-]{32}$/

export type ManageBlock = 'cancelled' | 'completed' | 'too_late' | null

export function manageBlock(b: { status: string; date: string }, today = jamaicaToday()): ManageBlock {
  if (b.status === 'cancelled') return 'cancelled'
  if (b.status === 'completed') return 'completed'
  if (b.date <= today) return 'too_late'
  return null
}

export const BLOCK_TEXT: Record<Exclude<ManageBlock, null>, string> = {
  cancelled: 'This booking was cancelled.',
  completed: 'This visit has been completed.',
  too_late: 'Changes online close the day before the visit. Please call or WhatsApp us to change it now.',
}

/** Window start/end in Jamaica time (UTC−5, no daylight saving), as UTC hours. */
const WINDOW_UTC: Record<BookingWindow, [number, number]> = { morning: [13, 17], afternoon: [17, 22] }

function stamp(date: string, hourUtc: number): string {
  return `${date.replace(/-/g, '')}T${String(hourUtc).padStart(2, '0')}0000Z`
}

const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')

/**
 * A calendar file for the visit with two reminders (the day before and two
 * hours before). Times are the booked window, not an exact arrival time.
 */
export function bookingIcs(b: { bookingNo: string; serviceName: string; date: string; window: BookingWindow; address?: string | null }, manageUrl?: string): string {
  const [start, end] = WINDOW_UTC[b.window]
  const desc = [`Kingston Energies visit, reference ${b.bookingNo}.`, `Arrival window: ${WINDOW_LABEL[b.window]}. We'll call to confirm the time.`, manageUrl ? `Move or cancel: ${manageUrl}` : ''].filter(Boolean).join('\n')
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kingston Energies//Bookings//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${b.bookingNo}@kingstonenergies.com`,
    `DTSTAMP:${now}`,
    `DTSTART:${stamp(b.date, start)}`,
    `DTEND:${stamp(b.date, end)}`,
    `SUMMARY:${esc(`${b.serviceName} (Kingston Energies)`)}`,
    `DESCRIPTION:${esc(desc)}`,
    ...(b.address ? [`LOCATION:${esc(b.address)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Kingston Energies visit tomorrow',
    'TRIGGER:-P1D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Kingston Energies visit in 2 hours',
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** The Jamaica date after `today`, for the day-before reminder run. */
export function tomorrowIn(today = jamaicaToday()): string {
  const d = new Date(`${today}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
