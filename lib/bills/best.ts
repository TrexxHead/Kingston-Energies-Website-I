/** The bill with the lowest daily use, from real meter readings only. Needs three bills before "best" means anything. */
export function bestBill<T extends { perDay: number; readingType: string }>(rows: T[]): T | null {
  const real = rows.filter((r) => r.readingType !== 'estimated' && r.perDay > 0)
  return rows.length >= 3 && real.length ? real.reduce((a, b) => (b.perDay <= a.perDay ? b : a)) : null
}

/** A repeating calendar reminder a week after the usual bill date, starting with the next one from today. */
export function monthlyReminderIcs(lastPeriodEnd: string, today: string): string {
  const day = Math.min(28, new Date(Date.parse(`${lastPeriodEnd}T00:00:00Z`) + 7 * 864e5).getUTCDate())
  const [y, m, d] = today.split('-').map(Number)
  const start = new Date(Date.UTC(y, m - 1 + (day > d ? 0 : 1), day))
  const stamp = (x: Date) => x.toISOString().slice(0, 10).replace(/-/g, '')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kingston Energies//Bill reminder//EN',
    'BEGIN:VEVENT',
    'UID:monthly-bill@kingstonenergies',
    `DTSTAMP:${stamp(new Date())}T000000Z`,
    `DTSTART;VALUE=DATE:${stamp(start)}`,
    `DTEND;VALUE=DATE:${stamp(new Date(start.getTime() + 864e5))}`,
    'RRULE:FREQ=MONTHLY',
    'SUMMARY:Add my JPS bill',
    'DESCRIPTION:Save this month’s bill in the Kingston Energies Bill Explainer to keep your history going.',
    'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', 'DESCRIPTION:Add my JPS bill', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
}
