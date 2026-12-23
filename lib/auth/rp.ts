/** The site a passkey belongs to. "www." is dropped so one passkey works on both addresses. */
export function rpFromHost(host: string): { id: string; origin: string } {
  const name = host.split(':')[0].toLowerCase()
  const local = name === 'localhost'
  return { id: name.replace(/^www\./, ''), origin: `${local ? 'http' : 'https'}://${host.toLowerCase()}` }
}

/** A plain name for the device, from its browser string. */
export function deviceName(ua: string): string {
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android phone or tablet'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows computer'
  if (/CrOS/.test(ua)) return 'Chromebook'
  return 'This device'
}
