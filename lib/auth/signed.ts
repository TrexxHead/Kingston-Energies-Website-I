import { createHmac, timingSafeEqual } from 'crypto'

const mac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('base64url')

/** A short-lived value the browser can carry but not change. */
export function sign(data: Record<string, unknown>, ttlMs: number, secret = process.env.NEXTAUTH_SECRET ?? '', now = Date.now()): string {
  if (!secret) throw new Error('NEXTAUTH_SECRET is not set')
  const body = Buffer.from(JSON.stringify({ ...data, exp: now + ttlMs })).toString('base64url')
  return `${body}.${mac(secret, body)}`
}

export function unsign<T>(value: string | undefined, secret = process.env.NEXTAUTH_SECRET ?? '', now = Date.now()): T | null {
  if (!value || !secret) return null
  const [body, sig] = value.split('.')
  if (!body || !sig) return null
  const want = Buffer.from(mac(secret, body))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString()) as T & { exp: number }
    return data.exp > now ? data : null
  } catch {
    return null
  }
}
