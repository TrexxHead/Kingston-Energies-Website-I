/** A one-event calendar file for a follow-up reminder — works with phone and desktop calendars, no account needed. */
export function followUpIcs(title: string, date: string, note: string): string {
  const d = date.replace(/-/g, '')
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  const end = next.toISOString().slice(0, 10).replace(/-/g, '')
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kingston Energies//Net billing tracker//EN',
    'BEGIN:VEVENT',
    `UID:nb-${d}-${title.replace(/\W+/g, '').slice(0, 20)}@kingstonenergies`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(`Net billing: follow up — ${title}`)}`,
    `DESCRIPTION:${esc(note || 'Check progress with JPS or your installer.')}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT9H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Follow up: ${title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}
