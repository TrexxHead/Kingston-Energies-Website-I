/**
 * Jamaica's public holidays, so delivery estimates and booking dates never
 * land on one. Fixed by the Holidays (Public General) Act: a holiday that
 * falls on a Sunday is kept on the Monday; Labour Day also moves when 23 May
 * is a Saturday. One-off proclaimed days aren't here.
 */
const iso = (d: Date) => d.toISOString().slice(0, 10)
const at = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12))
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)

/** Easter Sunday (Gregorian, Meeus/Jones/Butcher). */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return at(y, Math.floor(n / 31), (n % 31) + 1)
}

export function jamaicaHolidays(y: number): Set<string> {
  const out = new Set<string>()
  const add = (d: Date) => {
    let x = d
    if (x.getUTCDay() === 0) x = plus(x, 1)
    while (out.has(iso(x))) x = plus(x, 1)
    out.add(iso(d))
    out.add(iso(x))
  }
  const e = easter(y)
  ;[at(y, 1, 1), plus(e, -46), plus(e, -2), plus(e, 1)].forEach(add)
  const labour = at(y, 5, 23)
  add(labour.getUTCDay() === 6 ? plus(labour, 2) : labour)
  ;[at(y, 8, 1), at(y, 8, 6)].forEach(add)
  const oct = at(y, 10, 1)
  add(plus(oct, ((8 - oct.getUTCDay()) % 7) + 14)) // National Heroes Day, third Monday
  // Boxing Day first, so a Sunday Christmas moves past it to the 27th.
  ;[at(y, 12, 26), at(y, 12, 25)].forEach(add)
  return out
}

/** YYYY-MM-DD → is it a public holiday? */
export const isHoliday = (date: string) => jamaicaHolidays(Number(date.slice(0, 4))).has(date)
