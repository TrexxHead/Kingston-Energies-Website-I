/** Clock maths for the home-charging dial: hours past midnight, 0–24, in half-hour steps. */
export const wrap24 = (h: number) => ((h % 24) + 24) % 24
export const snapHalf = (h: number) => wrap24(Math.round(h * 2) / 2)
/** Hours from plugging in to unplugging; the same time twice means a full day, not none. */
export const parkedHours = (from: number, to: number) => wrap24(to - from) || 24
/** Pointer position relative to the dial's centre → hour (midnight at the top, clockwise). */
export const hourAt = (dx: number, dy: number) => snapHalf((Math.atan2(dx, -dy) / (2 * Math.PI)) * 24)
export const toTime = (h: number) => `${String(Math.floor(wrap24(h))).padStart(2, '0')}:${String(Math.round((wrap24(h) % 1) * 60) % 60).padStart(2, '0')}`
export const fromTime = (t: string): number | null => {
  const m = /^(\d{2}):(\d{2})/.exec(t)
  return m ? Number(m[1]) + Number(m[2]) / 60 : null
}
/** "10:30 pm", rounded to the nearest five minutes: a charging estimate isn't minute-exact. */
export function sayTime(h: number): string {
  const mins = (Math.round((wrap24(h) * 60) / 5) * 5) % 1440
  const hr = Math.floor(mins / 60)
  const mm = mins % 60
  return `${hr % 12 || 12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${hr < 12 ? 'am' : 'pm'}`
}
